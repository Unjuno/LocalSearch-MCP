// Extractive context for an MCP agent. Never infer or synthesize an answer here.
// [start,end) offsets refer to UTF-16 indices in the hash-covered extracted text.
import { answerIntent, support } from "./answer";

const common = new Set(
  "which of a an or in if what why how on for to the and is it its when into my with does do all official documentation page function current use used who has are called named name this that docs using about where whether".split(
    " ",
  ),
);
function features(s: string) {
  const folded = s.normalize("NFKC").toLowerCase()
    .replace(/(?:^|\s)-?(?:site|filetype):\S+/g, " ");
  const out = new Set<string>();
  for (const t of folded.match(/[\u3040-\u30ff\u3400-\u9fff]+|[a-z0-9_]+/g) ??
    []) {
    if (/[ぁ-ヿ一-龥]/.test(t)) {
      for (let i = 0; i < t.length - 1; i++)
        if (
          !/です|ます|か。|とは|のか|して|しま|せよ|ない|する|つい|いて/.test(
            t.slice(i, i + 2),
          )
        )
          out.add(t.slice(i, i + 2));
    } else if (t.length > 1 && !common.has(t)) out.add(t);
  }
  return [...out].slice(0, 32);
}

// Recurrent navigation or repeated FAQ headings can consume every selected
// slot. Compare local bigrams, retaining the original passage and offsets.
function shingles(s: string) {
  const words = s.normalize("NFKC").toLowerCase()
    .match(/[a-z0-9_]+|[\u3040-\u30ff\u3400-\u9fff]{1,3}/g) ?? [];
  const out = new Set<string>();
  for (let i = 1; i < words.length; i++) out.add(words[i - 1] + " " + words[i]);
  return out;
}
function repeated(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return false;
  const limit = 0.87 * Math.max(a.size, b.size);
  if (Math.min(a.size, b.size) < limit) return false;
  let common = 0;
  for (const pair of a) if (b.has(pair) && ++common >= limit) return true;
  return false;
}
export function contexts(text: string, query: string) {
  const tokens = features(query);
  const expected = new Set(tokens);
  if (!text.trim()) return [];
  if (text.length <= 7000) return [{ start: 0, end: text.length, text }];
  const intent = answerIntent(query);
  const endIndex = (x: number) =>
    x < text.length && /[\udc00-\udfff]/.test(text[x]) ? x - 1 : x;
  const length = 960,
    stride = 660;
  const pool: { start: number; end: number; score: number; direct: boolean; concentrated: number }[] =
    [];
  const frequencies = tokens.map(() => 0);
  const hits: number[][] = [];
  for (let n = 0; n < text.length; n += stride) {
    const start = endIndex(n),
      end = endIndex(Math.min(text.length, start + length));
    const chunk = text.slice(start, end).normalize("NFKC").toLowerCase();
    const words = new Map<string, number>();
    for (const w of chunk.matchAll(/[a-z0-9_]+/g)) {
      if (expected.has(w[0]) && !words.has(w[0])) words.set(w[0], w.index);
    }
    const match: number[] = [];
    const offsets: number[] = [];
    tokens.forEach((t, i) => {
      const offset = words.get(t) ?? (/[ぁ-ヿ一-龥]/.test(t) ? chunk.indexOf(t) : -1);
      if (offset >= 0) {
        frequencies[i]++;
        match.push(i);
        offsets.push(offset);
      }
    });
    // Reward terms found together within the maximum citation length.
    // This is a ranking cue only. Do not use it as proof of support.
    offsets.sort((a,b) => a-b);
    let concentrated = 0;
    for (let lo = 0, hi = 0; hi < offsets.length; hi++) {
      while (offsets[hi] - offsets[lo] >= 360) lo++;
      concentrated = Math.max(concentrated, hi - lo + 1);
    }
    hits.push(match);
    const direct = match.length > 0 && support(intent, chunk).direct;
    pool.push({ start, end, score: 0, direct, concentrated });
    if (end >= text.length) break;
  }
  pool.forEach((chunk, j) => {
    const terms = hits[j];
    chunk.score =
      terms.reduce(
        (s, i) =>
          s + Math.log(1 + (pool.length + 0.5) / (frequencies[i] + 0.5)),
        0,
      ) *
      (1 + Math.min(chunk.concentrated, 8) * 0.08) *
      (chunk.direct ? (intent.acronym || intent.parameter || intent.flags.length ? 2 : 1.25) : 1);
  });
  const best = [pool[0]];
  const seen = [shingles(text.slice(pool[0].start, pool[0].end))];
  const deferred: typeof pool = [];
  for (const x of [...pool].sort(
    (a, b) => b.score - a.score || a.start - b.start,
  )) {
    if (x === pool[0]) continue;
    if (x.score === 0) {
      deferred.push(x);
      if (deferred.length + best.length >= 7) break;
      continue;
    }
    const fingerprint = shingles(text.slice(x.start, x.end));
    if (seen.some((s, j) => (!x.direct || best[j].direct) && repeated(s, fingerprint))) {
      deferred.push(x);
    } else {
      best.push(x);
      seen.push(fingerprint);
    }
    if (best.length >= 7) break;
  }
  best.push(...deferred.slice(0, 7 - best.length));
  const spans = best
    .sort((a, b) => a.start - b.start)
    .map(({ start, end }) => ({ start, end, text: text.slice(start, end) }));
  return spans;
}
