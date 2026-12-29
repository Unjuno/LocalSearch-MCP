// Optional transport encoding applied *after* lean projection. Direct readers
// still see the ordered URLs, titles, snippets, literal evidence, decisions,
// next calls and error/retry fields. expandCompact reverses version 1.
type Row = Record<string, unknown>;
type Hit = Row & { providers: Row[] };
type Span = { start: number; end: number; text: string };
type Search = Row & { results: Hit[]; engines: Row[]; agent: Row };
type Extraction = Row & {
  windows: Span[];
  passages: (Row & { start: number; end: number })[];
  agent: { evidence: Row[] };
};
type ResponseText = { content: { type: string; text: string }[] };

const searchDefaults = {
  mode: "web",
  request_category: "web",
  excluded: 0,
  deferred_providers: [],
  related_sites: [],
  page_budget_exhausted: false,
  filters: { include: [], exclude: [], filetype: "", phrases: [] },
};
const agentDefaults = { pages: [], read_attempts: 0 };
const engineDefaults = { scope: "general", variant: "focused", attempted: true, status: "ok", count: 0 };
const hitDefaults = { published_at: null, language: null };
const emptySections = { headings: [], tables: [], code: [], math: [], links: [] };

// A field must be present to be elided. Fall back to plain lean JSON if a
// future implementation changes a required key instead of fabricating data.
const hasKeys = (r: Row, defaults: Row) => Object.keys(defaults).every((k) => Object.hasOwn(r, k));
function trim(r: Row, defaults: Row): Row {
  const out = { ...r };
  for (const [k, v] of Object.entries(defaults))
    if (r[k] === v || (v && typeof v === "object" && JSON.stringify(r[k]) === JSON.stringify(v)))
      delete out[k];
  return out;
}

function packSearch(data: Search) {
  const { agent, results, engines } = data;
  if (
    !agent ||
    !Array.isArray(results) ||
    !Array.isArray(engines) ||
    !hasKeys(data, searchDefaults) ||
    !hasKeys(agent, agentDefaults) ||
    Object.hasOwn(data, "credits") ||
    (data.search_mode === "research" && !Object.hasOwn(data, "ranking_query")) ||
    !Object.hasOwn(agent, "source_scope") ||
    !engines.every(
      (e) =>
        hasKeys(e, engineDefaults) &&
        typeof e.attempted === "boolean" &&
        (!e.attempted || Object.hasOwn(e, "requests")),
    ) ||
    !results.every(
      (h) =>
        Array.isArray(h.providers) &&
        hasKeys(h, hitDefaults) &&
        (data.search_mode === "research" || Object.hasOwn(h, "kind")),
    )
  )
    return data;
  const credits: Record<string, Row> = Object.create(null);
  const hits = results.map((hit) => {
    const row = trim(hit, hitDefaults);
    if (data.search_mode !== "research" && hit.kind === "external") delete row.kind;
    row.providers = hit.providers.map((record) => {
      const { engine, rank, attribution, license, source, ...other } = record;
      if (
        typeof engine !== "string" ||
        typeof rank !== "number" ||
        typeof attribution !== "string" ||
        typeof license !== "string" ||
        Object.keys(other).length
      )
        return record;
      const credit = (credits[engine] ??= { attribution, license });
      // Different records from one engine can have distinct attribution URLs.
      if (credit.attribution !== attribution || credit.license !== license) return record;
      return source === undefined ? [engine, rank] : [engine, rank, source];
    });
    return row;
  });
  const root = trim(data, searchDefaults);
  if (data.search_mode === "research" && data.ranking_query === data.query) delete root.ranking_query;
  const details = trim(agent, agentDefaults);
  if (details.source_scope === data.source_status) delete details.source_scope;
  return {
    compact_version: 1,
    ...root,
    agent: details,
    engines: engines.map((e) =>
      trim(e, e.attempted ? { ...engineDefaults, requests: 1 } : engineDefaults),
    ),
    results: hits,
    ...(Object.keys(credits).length ? { credits } : {}),
  };
}

function unpackSearch(data: Search) {
  const { compact_version, credits, ...rest } = data;
  const refs = credits as Record<string, Row>;
  return {
    ...structuredClone(searchDefaults),
    ...(data.search_mode === "research" ? { ranking_query: data.query } : {}),
    ...rest,
    agent: { ...structuredClone(agentDefaults), source_scope: data.source_status, ...data.agent },
    engines: data.engines.map((e) => ({
      ...engineDefaults,
      ...(e.attempted === false ? {} : { requests: 1 }),
      ...e,
    })),
    results: data.results.map((hit) => ({
      ...hitDefaults,
      ...(data.search_mode === "research" ? {} : { kind: "external" }),
      ...hit,
      providers: hit.providers.map((p) => {
        if (!Array.isArray(p)) return p;
        const [engine, rank, source] = p;
        if (!Object.hasOwn(refs, engine)) throw Error("Missing provider credit");
        return { engine, rank, ...refs[engine], ...(source === undefined ? {} : { source }) };
      }),
    })),
  };
}

function fragment(windows: Span[], start: number, end: number) {
  const w = windows.find((v) => v.start <= start && end <= v.end);
  return w?.text.slice(start - w.start, end - w.start);
}

function packExtract(data: Extraction) {
  if (
    !Array.isArray(data.windows) ||
    !Array.isArray(data.passages) ||
    !Array.isArray(data.agent?.evidence) ||
    typeof data.excerpt !== "string" ||
    !data.sections ||
    Object.hasOwn(data, "window_ranges") ||
    data.passages.some((p) => typeof p.excerpt !== "string")
  )
    return data;
  const windows: Span[] = [];
  for (const w of data.windows) {
    const last = windows.at(-1);
    // Merge contiguous windows only when their UTF-16 positions and common
    // characters agree. Never concatenate through a gap in the source.
    if (
      !Number.isSafeInteger(w.start) ||
      !Number.isSafeInteger(w.end) ||
      typeof w.text !== "string" ||
      w.end - w.start !== w.text.length ||
      Object.keys(w).length !== 3
    )
      return data;
    if (!last || w.start > last.end) windows.push({ ...w });
    else {
      const overlap = last.end - w.start;
      if (
        w.start < last.start ||
        w.end < last.end ||
        last.text.slice(w.start - last.start) !== w.text.slice(0, overlap)
      )
        return data;
      last.text += w.text.slice(overlap);
      last.end = w.end;
    }
  }
  const out: Row = { compact_version: 1, ...data, windows };
  if (JSON.stringify(data.sections) === JSON.stringify(emptySections)) delete out.sections;
  if (windows.length !== data.windows.length)
    out.window_ranges = data.windows.map((w) => [w.start, w.end]);
  if (data.excerpt === data.agent.evidence[0]?.quote) delete out.excerpt;
  out.passages = data.passages.map(({ excerpt, ...span }) =>
    excerpt === fragment(windows, span.start, span.end) ? span : { ...span, excerpt },
  );
  return out;
}

function unpackExtract(data: Extraction) {
  const { compact_version, window_ranges, ...rest } = data;
  const ranges = window_ranges as [number, number][] | undefined;
  const slice = (start: number, end: number) => {
    const part = fragment(data.windows, start, end);
    if (part === undefined) throw Error("Missing source text");
    return part;
  };
  return {
    sections: structuredClone(emptySections),
    ...rest,
    excerpt: data.excerpt ?? data.agent.evidence[0]?.quote,
    passages: data.passages.map((p) => ({ ...p, excerpt: p.excerpt ?? slice(p.start, p.end) })),
    windows: ranges
      ? ranges.map(([start, end]) => ({ start, end, text: slice(start, end) }))
      : data.windows,
  };
}

export function compactData(name: string, data: unknown): unknown {
  if (!data || typeof data !== "object" || Object.hasOwn(data, "compact_version")) return data;
  if (name === "search_web") return packSearch(data as Search);
  if (name === "extract") return packExtract(data as Extraction);
  return data;
}
export function expandCompact(name: string, data: unknown): unknown {
  if ((data as Row)?.compact_version !== 1) return data;
  if (name === "search_web") return unpackSearch(data as Search);
  if (name === "extract") return unpackExtract(data as Extraction);
  return data;
}
export function compactResult(name: string, response: ResponseText) {
  if (
    (name !== "search_web" && name !== "extract") ||
    Object.hasOwn(response, "isError") ||
    response.content.length !== 1 ||
    response.content[0].type !== "text"
  )
    return response;
  const original = response.content[0].text;
  const text = JSON.stringify(compactData(name, JSON.parse(original)));
  if (text.length >= original.length) return response;
  return { ...response, content: [{ ...response.content[0], text }] };
}
