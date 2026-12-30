import { concepts, conceptSpans } from "./concepts";
import { localPlan, localPassage, fold } from "./local-ranking";
import { normalize } from "./lexical";
import { featureVersion } from "./fields";

type Row = {
  id: number;
  title: string;
  source: string;
  body: string;
  stamp: string;
  guide: number;
  score: number;
  matches: number;
  lexical: number;
};
type Metadata = {
  n: number;
  tl: number;
  bl: number;
  version: number;
  term: string;
  df: number;
};

// Return null when the existing FTS5 path is preferable or backfill is pending.
// Term frequencies and document frequencies are restricted to the same scope.
export async function fieldSearch(
  db: D1Database,
  owner: string,
  guide: string,
  terms: string[],
  query: string,
  limit: number,
  mode: string,
  leading?: ReadonlySet<number>,
) {
  const topics = mode === "bm25f" ? new Map<string, number>() : concepts(query);
  if (mode === "auto" && !topics.size) return null;
  const plan = localPlan(terms, query);
  const weights = new Map<string, number>();
  const semanticOnly = mode === "semantic" || mode === "auto";
  if (!semanticOnly)
    for (const term of plan.query) weights.set(term, plan.forms.get(term) === term ? 1 : 0.5);
  for (const key of topics.keys()) weights.set(":" + key, semanticOnly ? 1 : 0.85);
  if (!weights.size) return [];
  const [corpus, counts] = await db.batch<Metadata>([
    db
      .prepare(
        "SELECT count(*) AS n,avg(title_len) AS tl,avg(body_len) AS bl,min(feature_version) AS version FROM docs WHERE owner IN (?,?)",
      )
      .bind(owner, guide),
    db
      .prepare(
        `SELECT term,count(*) AS df FROM field_terms INDEXED BY term_lookup
     WHERE owner IN (?,?) AND term IN (SELECT value FROM json_each(?)) GROUP BY term`,
      )
      .bind(owner, guide, JSON.stringify([...weights.keys()])),
  ]);
  const { n, tl, bl, version } = corpus.results[0];
  if (!n) return [];
  if (version < featureVersion) return null;
  const scored = counts.results.map(({ term, df }) => [
    term,
    weights.get(term)! * Math.log1p((n - df + 0.5) / (df + 0.5)),
    term.startsWith(":") ? 1 : 0,
  ]);
  if (!scored.length) return [];
  // Normalize title and body separately before combining frequencies.
  // Saturate once per term. Load candidate text only after aggregation.
  // Script-specific unigrams and bigrams can inflate the lexical length
  // of a translated passage. Limit only the outlier penalty on concepts.
  const pool = await db
    .prepare(
      `WITH contribution AS (
  SELECT f.doc AS id,json_extract(q.value,'$[1]') AS weight,json_extract(q.value,'$[2]') AS semantic,
   (3.0*f.title_tf/(0.65+0.35*d.title_len/?)
     +f.body_tf/(0.30+0.70*(CASE WHEN json_extract(q.value,'$[2]')=1
        THEN min(d.body_len/?,4.0) ELSE d.body_len/? END))) AS tf
  FROM json_each(?) AS q CROSS JOIN field_terms AS f INDEXED BY term_lookup CROSS JOIN docs AS d
  WHERE f.owner IN (?,?) AND f.term=json_extract(q.value,'$[0]') AND f.doc=d.id AND d.owner=f.owner
 ), ranked AS (
   SELECT id,sum(weight*2.2*tf/(1.2+tf)) AS score,sum(semantic) AS matches,count(*)-sum(semantic) AS lexical
   FROM contribution GROUP BY id ORDER BY score DESC,id LIMIT 10
 )
 SELECT d.id,d.title,d.source,d.stamp,d.owner<>? AS guide,d.body,r.score,r.matches,r.lexical
 FROM ranked r JOIN docs d ON d.id=r.id WHERE d.owner IN (?,?) ORDER BY r.score DESC,d.id`,
    )
    .bind(
      Math.max(1, tl),
      Math.max(1, bl),
      Math.max(1, bl),
      JSON.stringify(scored),
      owner,
      guide,
      owner,
      owner,
      guide,
    )
    .all<Row>();
  const hits = [];
  for (const item of pool.results) {
    // Filter after SQL's top ten so the candidate pool stays unchanged.
    // The leading lexical hits always keep their original excerpts.
    if (leading?.has(item.id)) continue;
    // With no literal anchor, avoid returning an unrelated hit for
    // a single generic concept in a multi-part question.
    if (mode === "auto" && !leading?.size && item.matches < 2 && plan.anchors.size >= 3) continue;
    const { body, matches, lexical, ...rest } = item;
    const folded = fold(body);
    const { incidental, ...span } = localPassage(body, normalize(item.title), plan, folded);
    if (!matches && incidental) continue;
    const quote =
      matches && (!lexical || incidental || mode === "semantic") && body.length > 190
        ? semanticWindow(body, topics, span, folded)
        : span;
    hits.push({ ...rest, ...quote, kind: "local", concept_matches: matches });
    if (hits.length === limit) break;
  }
  return hits;
}

type Passage = Omit<ReturnType<typeof localPassage>, "incidental">;
function semanticWindow(
  body: string,
  topics: Map<string, number>,
  fallback: Passage,
  { text, original }: ReturnType<typeof fold>,
): Passage {
  const occurrences = conceptSpans(text).filter((x) => topics.has(x.key));
  if (!occurrences.length) return fallback;
  let best = 0,
    start = 0,
    lo = 0;
  const found = new Map<string, number>();
  for (const event of occurrences) {
    found.set(event.key, (found.get(event.key) ?? 0) + 1);
    while (occurrences[lo] !== event) {
      const first = occurrences[lo],
        count = found.get(first.key)!;
      if (count === 1 && original(event.end) - original(first.start) <= 150) break;
      if (count === 1) found.delete(first.key);
      else found.set(first.key, count - 1);
      lo++;
    }
    const first = original(occurrences[lo].start),
      span = original(event.end) - first;
    const score = found.size + 1 / (1 + span / 70);
    if (score > best) {
      best = score;
      start = Math.max(0, Math.min(body.length - 190, first - Math.floor((190 - span) / 3)));
    }
  }
  if (start && /[\udc00-\udfff]/.test(body[start])) start--;
  let end = start + 190;
  if (end < body.length && /[\udc00-\udfff]/.test(body[end])) end--;
  return {
    ...fallback,
    snippet_start: start,
    snippet_end: end,
    snippet: (start ? "…" : "") + body.slice(start, end) + (end < body.length ? "…" : ""),
  };
}
