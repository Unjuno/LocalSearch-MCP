// Query-time analysis. Existing FTS5 rows remain usable.
const common = new Set(
  (
    "a an the of or and but as at by for from in into on to with is are was were be been " +
    "being does do did this that these those which what where when why who how can could " +
    "should would i we it its my me you your please tell if than then there have has had " +
    "です すか ます した まし てい いる する して され れる さい くだ ださ いて つい につ " +
    "とは のは はど どの どこ んな いつ を教 教え えて たい 何を 何が 何で かを"
  ).split(" "),
);

function englishForms(t: string): string[] {
  if (/ies$/.test(t)) return [t.slice(0, -3) + "y"];
  if (/(?:ches|shes|xes|sses)$/.test(t)) return [t.slice(0, -2)];
  if (/[^siu]s$/.test(t)) return [t.slice(0, -1)];
  if (/[a-z]{3}(?:ing|ed)$/.test(t)) {
    const root = t.replace(/(?:ing|ed)$/, "");
    return /([^aeiou])\1$/.test(root) && !/ss$/.test(root)
      ? [root, root.slice(0, -1)]
      : [root, root + "e"];
  }
  if (/[^aeiou]y$/.test(t)) return [t.slice(0, -1) + "ies"];
  return /[sxz]$/.test(t) ? [] : [t + "s"];
}

export function localPlan(terms: string[], rawQuery = "") {
  const acronyms = new Set(
    (rawQuery.normalize("NFKC").match(/\b[A-Z]{2,}\b/g) ?? []).map((t) => t.toLowerCase()),
  );
  const content = terms.filter(
    (t) =>
      acronyms.has(t) ||
      (!common.has(t) &&
        !/^(?:[がをはにのへでと]|[をがはのでとへ][ぁ-ん]|[ぁ-ん][はをがのにでとへ])$/u.test(t)),
  );
  const focus = terms.length > 2 && content.length ? content : terms;
  const forms = new Map(focus.map((t) => [t, t]));
  // Variants share one coverage slot. Keep short literal searches exact.
  if (terms.length >= 3)
    for (const t of focus) {
      if (acronyms.has(t) || !/^[a-z]{4,30}$/.test(t)) continue;
      const alternatives = englishForms(t);
      for (const key of alternatives) if (!forms.has(key) && !common.has(key)) forms.set(key, t);
    }
  // FTS5 scores each query phrase separately. Include each literal English
  // term twice to favor the original spelling over its inflections.
  const query = [...forms.keys()];
  if (forms.size > focus.length) query.push(...focus.filter((t) => /^[a-z]+$/.test(t)));
  const question =
    /[?？]|ですか|ますか|教えて|何時|いくら|いつ|どこ|^(?:what|where|which|when|how|why)\b/i.test(
      rawQuery,
    );
  // Keep Japanese bigrams across particles for BM25, but avoid treating
  // an incidental match on a grammatical boundary as evidence of a topic.
  const anchors = new Set(
    focus.filter(
      (t) =>
        !/[をにはのがへと何]/u.test(t) &&
        !/^(?:many|much|would|could|should|please|tell)$/i.test(t),
    ),
  );
  const jpKeys = [...forms.keys()].filter(key => japanese.test(key));
  return { focus, forms, query, question, anchors, jpKeys };
}

type Plan = ReturnType<typeof localPlan>;
type Occurrence = { start: number; end: number; term: string };
const width = 190;
const japanese = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々]/u;
let segmenter: Intl.Segmenter | undefined;
export function fold(body: string) {
  const normalized = body.normalize("NFKC");
  const text = normalized.toLowerCase();
  if (
    text.length === body.length &&
    (normalized === body || /^[\x00-\x7f\u3041-\u30ff\u3400-\u9fff\uff01-\uff5e]*$/u.test(body))
  )
    return { text, original: (offset: number) => offset };
  // Preserve source offsets when a normalized spelling changes length.
  const bounds: number[] = [];
  let folded = "";
  // Only independent BMP graphemes.
  if (/^[\x20-\x7e\n\u3041-\u3096\u30a1-\u30ff\u3200-\u9fff\uff01-\uff5e]*$/u.test(body) && !/\p{M}/u.test(body)) {
    for(let i=0;i<body.length;i++){
      const part=body[i].normalize("NFKC").toLowerCase();
      for(let j=0;j<part.length;j++)bounds.push(i);
      folded+=part;
    }
    return {text:folded,original:(offset:number)=>bounds[offset]??body.length};
  }
  segmenter ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });
  for (const { segment, index } of segmenter.segment(body)) {
    const part = segment.normalize("NFKC").toLowerCase();
    for (let i = 0; i < part.length; i++) bounds.push(index);
    folded += part;
  }
  return { text: folded, original: (offset: number) => bounds[offset] ?? body.length };
}

export function localPassage(body: string, title: string, plan: Plan) {
  const { text, original } = fold(body);
  const seen = new Set<string>();
  const events: Occurrence[] = [];
  const jpKeys = plan.jpKeys;
  const words = /[\p{Script=Latin}\p{N}]+|[\p{L}]/gu;
  for (const key of jpKeys) {
    if (title.includes(key)) seen.add(plan.forms.get(key)!);
  }
  if(plan.forms.size>jpKeys.length) for (const match of title.matchAll(words)) {
    const term = plan.forms.get(match[0]);
    if (term) seen.add(term);
  }
  const inTitle = new Set(seen);
  const collect = (start: number, key: string, term: string) => {
    seen.add(term);
    if (body.length > width)
      events.push({ start: original(start), end: original(start + key.length), term });
  };
  if (plan.forms.size > jpKeys.length) {
    for (const match of text.matchAll(words)) {
      const term = plan.forms.get(match[0]);
      if (term && !japanese.test(match[0])) collect(match.index, match[0], term);
    }
  }
  for (const key of jpKeys) {
    const term = plan.forms.get(key)!;
    for (let i = text.indexOf(key); i >= 0; i = text.indexOf(key, i + 1)) {
      collect(i, key, term);
      if (body.length <= width) break;
    }
  }
  if (jpKeys.length) events.sort((a, b) => a.start - b.start || a.end - b.end);
  // A sliding window maximizes distinct terms, breaking ties by proximity.
  // Repeated boilerplate cannot outscore an additional matched concept.
  const counts = new Map<string, number>();
  let lo = 0,
    best = 0,
    start = 0;
  for (const event of events) {
    counts.set(event.term, (counts.get(event.term) ?? 0) + 1);
    while (events[lo] !== event) {
      const first = events[lo],
        amount = counts.get(first.term)!;
      if (amount === 1 && event.end - first.start <= width - 40) break;
      if (amount === 1) counts.delete(first.term);
      else counts.set(first.term, amount - 1);
      lo++;
    }
    const first = events[lo],
      span = event.end - first.start;
    const score = counts.size + 1 / (1 + span / 70);
    if (score > best) {
      best = score;
      start = Math.max(
        0,
        Math.min(body.length - width, first.start - Math.floor((width - span) / 3)),
      );
    }
  }
  if (start && /[\udc00-\udfff]/.test(body[start])) start--;
  let end = Math.min(body.length, start + width);
  if (end < body.length && /[\udc00-\udfff]/.test(body[end])) end--;
  const snippet = (start ? "…" : "") + body.slice(start, end) + (end < body.length ? "…" : "");
  const anchors = [...plan.anchors].filter((term) => seen.has(term));
  const incidental =
    plan.question &&
    plan.anchors.size >= 3 &&
    anchors.length < 2 &&
    !anchors.some((term) => inTitle.has(term));
  return {
    snippet,
    coverage: seen.size / plan.focus.length,
    incidental,
    snippet_start: start,
    snippet_end: end,
  };
}
