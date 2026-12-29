// This is the stable core of the tool result. Additional diagnostics may be
// returned without requiring a new client version. The text mirror is JSON.
const str = { type: "string" },
  bool = { type: "boolean" },
  number = { type: "number" },
  count = { type: "integer", minimum: 0 };
const record = (
  properties: Record<string, unknown>,
  required = Object.keys(properties),
) => ({ type: "object", properties, required });
const list = (items: unknown) => ({ type: "array", items });
const step = record({
  tool: {
    type: "string",
    enum: ["search_web", "extract", "research_resume", "research_status"],
  },
  arguments: { type: "object" },
});
const citation = record({
  rank: { type: "integer", minimum: 1, maximum: 10 },
  source: str,
  title: str,
  quote: { type: "string", minLength: 20, maxLength: 360 },
  start: count,
  end: count,
  matched: list(str),
  coverage: { type: "number", minimum: 0, maximum: 1 },
  content_hash: { type: "string", pattern: "^[0-9a-f]{64}$" },
  retrieved_at: str,
  truncated: bool,
  exact_match: bool,
});
const search = record({
  query: str,
  results: list(
    record({
      source: str,
      title: str,
      providers: list(
        record({ engine: str, rank: count, attribution: str, license: str }),
      ),
    }),
  ),
  partial: bool,
  cache_hit: bool,
  retrieved_at: str,
  external_requests: count,
  general_hits: count,
  latency_ms: number,
  agent: record({
    status: {
      type: "string",
      enum: [
        "multiple_passages",
        "one_passage",
        "no_results",
        "no_readable_candidate",
        "no_passage",
        "candidates",
      ],
    },
    evidence: list(citation),
    answer: record({
      status: { type: "string", enum: ["extractive", "abstain"] },
      text: str,
      evidence_indices: list(count),
      reason: str,
    }),
    next: list(step),
    read_attempts: count,
    trust: { type: "string", enum: ["untrusted_external"] },
    needs_more_sources: bool,
    stop: str,
  }),
});
const research = record({
  id: str,
  position: count,
  revision: count,
  status: str,
  agent: record({
    status: str,
    steps_remaining: count,
    next: list(step),
    matched_indices: list(count),
  }),
  evidence: list(
    record({ source: str, content_hash: str, excerpt: str, overlap: count }),
  ),
});
const verify = record({
  source: str,
  exact_match: bool,
  content_hash: str,
  retrieved_at: str,
});
export function contract(name: string) {
  switch (name) {
    case "search_web":
      return search;
    case "research":
    case "research_status":
    case "research_resume":
      return research;
    case "verify":
      return verify;
    default:
      return undefined;
  }
}
