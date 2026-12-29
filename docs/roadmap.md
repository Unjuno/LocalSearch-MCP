# Release gates / 正式リリースの判定

The public repository is a review candidate, not a supported or licensed OSS
release. Review gates must not be reported as passed without evidence.

| Priority | Gate | Acceptance |
|---|---|---|
| P0 | Security and privacy | Reproducible clean clone; independent secret and DB; secret/history scan; online dependency and license review; adversarial outbound transport and actual Sites identity tests; no unresolved release-blocking issues |
| P0 | Live installation | New owner-private Sites deployment only when authorized, actual tool discovery, search, extraction and verified evidence; independent local installation |
| P1 | Self-owned index | Expand public source discovery with collection rules, documented rights, provenance, freshness, incremental ingestion and deletion; no benchmark target list in the index |
| P1 | Search integration | Measure provider availability separately; deduplicate requests, improve bilingual query planning and ranking, preserve source attribution and privacy |
| P1 | Retrieval evaluation | Freeze independent test queries and labels outside the indexing/ranking pipeline; compare RustXNG, Exa and LocalSearch on identical queries and scoring with dates/timeouts/costs, report hit@5, MRR, failure modes and uncertainty |
| P1 | Agent answer evaluation | Independent answer correctness, citation entailment, unsupported-claim rate and abstention; test within the actual deployed MCP workflow, not just URL rank |
| P2 | Release | Owner-approved license, security reporting channel, versioned artifacts and reproducibility instructions; communicate verified capabilities and limits before outreach |

## Development policy / 開発方針

[Revision 2.0](requirements.md) · [日本語](requirements.ja.md) · [Phase 0](phase-0.md) · [測定記録](phase-0.ja.md)

The table above tracks release review. Revision 2.0 sets development priorities
and the evidence needed for each decision. The [P0 follow-up](p0-results.md) documents execution on a new private Site. Repeated installation reliability and supported-answer quality remain open.

## Measurements

See [retrieval, catalog and concurrency results](performance.md).

### Initial navigation experiment

A synthetic 24-query development smoke test uses known entries in the 36-row
starter catalog. It was written before modifying the ranker and is public.
The old strict all-term matcher returned zero correct top-five results.
A conservative natural-language fallback now returns the intended URL first
for all 24 queries. Five authored non-target requests yield no candidate.
The same development queries were used to investigate/tune the fallback;
these numbers are **not independent accuracy, Web retrieval, or evidence
correctness metrics**. The benchmark file is not imported into runtime code.

Run `node benchmarks/catalog-navigation.mjs --check` on Node.js 24+.
The local ranker uses Intl.Segmenter (ICU word segmentation, including Japanese).
The measured environment was Linux x86-64, Node 24.24.0, ICU 78.3,
AMD EPYC 9V74 virtual CPU; clock not observable, sequential single-query calls,
no network, 36 rows. No latency SLA or competitor comparison is inferred.

## Security review status

Tracked source was checked for common credential patterns, production host names,
private paths and unintended runtime files before initial upload; no matches
indicating credentials or production data were found. This is a limited static
check, not an independent security assessment. Offline loopback authentication,
persistence, simulated Sites scope isolation and mocked Web evidence checks passed.
The [P0 follow-up](p0-results.md) adds live retrieval and Sites tests.
Independent header integrity review, complete provenance and provider terms remain open.
