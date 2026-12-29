// Preserve the original phrase for title search. Filter function words only in
// the fallback, where requiring every token would hide otherwise useful papers.
const stop = new Set(
  "a an the and or of by in on at to for with from as is are was were be been how what why when where which can could do does did about please find show give me".split(
    " ",
  ),
);
const cues =
  /\b(?:arxiv(?:\.org)?|papers?|preprints?|original paper|research paper|journal article|pdf|et al|pubmed|doi|abstract|full text|download)\b|(?:の)?(?:原著論文|原論文|論文|文献|全文|要旨|を探して|を教えて)/gi;

const idPattern =
  /(?:\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}|[a-z][a-z.-]*\/\d{2}(?:0[1-9]|1[0-2])\d{3})(?:v[1-9]\d*)?/i;
const recordPath = new RegExp(
  "^/(?:abs|pdf|html)/(" + idPattern.source + ")(?:\\.pdf)?/?$",
  "i",
);
function recordId(source: string) {
  try {
    const url = new URL(source);
    if (
      /^https?:$/.test(url.protocol) &&
      /^(?:www\.|export\.)?arxiv\.org$/i.test(url.hostname)
    )
      return url.pathname.match(recordPath)?.[1].toLowerCase();
  } catch {
    return;
  }
}

// Accept a single explicit identifier. An unrelated DOI, a decimal in a
// title, or a link on another domain must not redirect a title search.
const explicitId = new RegExp(
  "(?:^|\\s|\\[|\\()(?:(?:https?://doi\\.org/)?10\\.48550/arxiv\\.|arxiv\\s*:?\\s*)(" +
    idPattern.source +
    ")(?=$|[\\s)\\]。])",
  "i",
);
const bareId = new RegExp("^(" + idPattern.source + ")$", "i");
export function arxivId(query: string): string | undefined {
  const text = query.normalize("NFKC").trim();
  const url = text.match(/https?:\/\/\S+/i)?.[0];
  const linked = url && recordId(url);
  if (linked) return linked;
  const match =
    text.match(explicitId) ?? text.replace(cues, " ").trim().match(bareId);
  return match?.[1].toLowerCase();
}

function words(value: string): string[] {
  return value.normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? [];
}
function acronym(s: string) {
  return /^[a-zA-Z][a-zA-Z0-9]{1,15}$/.test(s) && /[A-Z0-9]/.test(s.slice(1));
}
const descriptor =
  /^(?:optimi[sz]er|algorithm|method|model|framework|architecture|dataset|network|system)s?$/i;

function subject(query: string) {
  const text = query.normalize("NFKC");
  const quoted = text.match(/["“「『]([^"”」』]+)["”」』]/)?.[1];
  const raw = quoted || text.replace(cues, " ");
  const phrase = words(raw);
  const content = phrase.filter((s) => !stop.has(s.toLowerCase()));
  const terms = [...new Set(content)];
  // A descriptor identifies the kind of work. It may be paraphrased or
  // absent from a subtitle. Keep any other qualifiers as required words.
  const compact = words(raw.replace(/([a-z0-9])[-‐‑](?=[a-z0-9])/gi, "$1"));
  const concise = compact.filter((s) => !stop.has(s.toLowerCase()));
  const kind =
    !quoted && concise.length === 2
      ? concise.find((s) => descriptor.test(s))
      : undefined;
  const name = kind ? concise.find((s) => !descriptor.test(s)) : undefined;
  return { phrase, terms, quoted, compact, name, kind };
}

function titleClause(tokens: string[]) {
  return 'ti:"' + tokens.join(" ") + '"';
}
export function arxivQuery(query: string) {
  const { phrase, terms, quoted, compact, name } = subject(query);
  const exact = titleClause(phrase.length ? phrase : words(query));
  if (!terms.length || quoted) return exact;
  if (name && /^[a-z][a-z0-9]{1,20}$/i.test(name)) {
    const expanded = phrase.filter((s) => !descriptor.test(s));
    const variants = new Set([
      exact,
      titleClause(expanded),
      titleClause([name]),
    ]);
    return [...variants].join(" OR ");
  }
  if (compact.length < phrase.length)
    return exact + " OR " + titleClause(compact);
  // Precision for explicit long title fragments. Matching the entire abstract
  // with stop words removed often mostly finds citations to the work.
  if (
    phrase.length >= 3 &&
    terms.length <= 4 &&
    phrase.every((x) => x === x.toLowerCase())
  )
    return exact;
  const shortName = terms.find(acronym);
  if (terms.length === 1 && (shortName || /\barxiv\b/i.test(query)))
    return titleClause(terms);
  const selected = shortName
    ? [shortName, ...terms.filter((s) => s !== shortName)]
    : terms;
  const fallback = selected
    .slice(0, 7)
    .map((s) => (s === shortName ? 'ti:"' : 'all:"') + s + '"')
    .join(" AND ");
  return exact + " OR (" + fallback + ")";
}

// A review or replication can repeat the entire requested title as its
// heading. Apply this penalty only to an unrequested subtitle.
const followUp =
  /\b(?:survey|revisited|revisiting|critique|replication|reproduction|reanalysis|extension|rethinking)\b/i;

// Match only returned paper URLs. A generic topic, an incidental acronym in a
// subtitle, or the provider name alone is not evidence of a particular work.
export function paperFit(query: string, title: string, source: string): number {
  const id = recordId(source);
  if (!id) return 0;
  const requested = arxivId(query);
  if (requested)
    return requested === id || requested === id.replace(/v\d+$/, "") ? 1 : 0;
  const { phrase, terms, quoted, compact, name, kind } = subject(query);
  const cleaned = title
    .normalize("NFKC")
    .replace(/^\s*\[(?:arxiv:)?[\d.v]+\]\s*/i, "")
    .replace(/\s*[|–—-]\s*arxiv(?:\.org)?\s*$/i, "")
    .trim();
  const raw = words(cleaned);
  const actual = raw.map((s) => s.toLowerCase());
  if (!actual.length) return 0;
  if (
    phrase.join(" ").toLowerCase() === actual.join(" ") &&
    (quoted ||
      (terms.length &&
        (phrase.length > 1 || acronym(terms[0]) || acronym(raw[0]))))
  )
    return 0.98;
  if (!terms.length) return 0;

  // Match the whole title head, never a substring of another method name.
  const head = cleaned.match(/^(.+?)(?:[:–—]|\s+-\s+)(.+)$/);
  const label = head?.[1] ?? cleaned;
  const labelWords = words(label);
  const key = label.replace(/[-‐‑\s]/g, "").toLowerCase();
  const alias = name || (compact.length === 1 ? compact[0] : undefined);
  if (
    alias &&
    alias.toLowerCase() === key &&
    /^[a-z][a-z0-9]{1,20}$/i.test(alias)
  ) {
    const named =
      acronym(alias) || acronym(labelWords.join("")) || labelWords.length > 1;
    const related =
      kind &&
      (kind.toLowerCase().startsWith("optimi")
        ? /\boptimi[sz]/i.test(cleaned)
        : actual.some(
            (s) => s.replace(/s$/, "") === kind.toLowerCase().replace(/s$/, ""),
          ));
    if (named || related || (kind && !head)) {
      if (head && followUp.test(head[2])) return 0.35;
      return !head ? 0.96 : related ? 0.95 : 0.89;
    }
  }
  if (
    head &&
    phrase.length > 1 &&
    phrase.join(" ").toLowerCase() === labelWords.join(" ").toLowerCase()
  )
    return followUp.test(head[2]) ? 0.35 : 0.92;
  const wanted = [...new Set(terms.map((s) => s.toLowerCase()))];
  const content = actual.filter((s) => !stop.has(s));
  const found = new Set(content);
  const matched = wanted.filter((s) => found.has(s)).length;
  const coverage = matched / wanted.length;
  const precision = matched / Math.max(1, found.size);
  const prefix = wanted.every((s, i) => content[i] === s);
  const named =
    acronym(terms[0]) &&
    actual[0] === wanted[0] &&
    /^[A-Z0-9]+\s*[:–—]/i.test(cleaned);
  // A cased acronym followed by the beginning of its subtitle, even when
  // the user typed it in lowercase. Require the whole leading phrase.
  if (head && /^[A-Z0-9]{2,}$/.test(label) && phrase.length>=2 &&
      phrase.every((part,i)=>part.toLowerCase()===actual[i]) && !followUp.test(head[2]))return 0.94;
  if (wanted.length === 1) return 0;
  if (coverage === 1 && prefix && (named || precision >= 0.4))
    return precision === 1 ? 0.96 : named ? 0.91 : 0.8;
  if (coverage === 1 && named) return 0.86;
  if (matched < 3 || coverage < 0.75 || precision < 0.4) return 0;
  return 0.5 * coverage + 0.32 * precision;
}
