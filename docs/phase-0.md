# Phase 0 · Competitive baseline

[日本語](phase-0.ja.md) · [Revision 2.0](requirements.md) · [Public pilot runner](../benchmarks/phase0.py)

**2026-12-29 JST · Pilot complete for two configurations. Competitive advantage remains unproven.**

The strongest lead is bilingual retrieval over documents the owner controls. The Web run exposed poor availability and large responses even when no results were returned. Before changing the ranker, establish a healthy Web baseline. At that point, live Sites execution and cost per supported correct answer remained open. See the [P0 follow-up](p0-results.md).

| Product decision | Evidence today | Decision |
| --- | --- | --- |
| R1 · Can Sites run it without a user-supplied host? | Five clean offline builds passed. Zero live trials in this initial pilot | UNCERTAIN |
| R2 · Can it find the right material? | Local index 36/40 at five. Constrained public Web 2/100 | No general quality claim |
| R3 · Does it save tokens per supported answer? | Counted tool schemas and returned JSON. No model usage or answer grading | UNCERTAIN |
| Reuse RustXNG? | Stronger on this constrained Web run, weaker on the experimental document index | Evaluate a separate optional backend before integration |

## Fixed conditions

- [LocalSearch d0bfea8](https://github.com/Unjuno/LocalSearch-MCP/commit/d0bfea80a718358a4a22f58337ee93b017ca4540) and [RustXNG v1.7.0](https://github.com/RustXNG/RustXNG/releases/tag/v1.7.0), official Linux x86-64 GNU binary checked against the release digest. Both started in fresh temporary state. No previous user documents or credentials. No changes to either search engine.
- Shared Linux x86-64 VM, AMD EPYC 9V74, guest-reported 2.596 GHz sample, frequency not locked. Node 24.24.0, SQLite 3.54.1 with FTS5, CPython 3.12.16, tiktoken 0.14.0. Batch size one per engine. LocalSearch used authenticated loopback HTTP and RustXNG used stdio. MCP protocol 2025-11-25. The different transports contribute to latency.
- Limit five. Times below are median / nearest-rank p95 in milliseconds from the client call through JSON-RPC decoding, excluding token counting, setup and ingestion. Hit@1 and Hit@5 count questions. MRR@5 averages reciprocal rank with misses scored zero. Differences use paired question bootstrap intervals at 95% with 20,000 resamples and seed 29122026. Intervals describe variation within the sampled questions. They do not account for Web outages, source bias or an imperfect index adapter.
- Model inference, generation, semantic citation verification, monetary cost, nDCG@10 and the proposed 1,000-question acceptance suite were outside this pilot. No measurement here certifies a release gate.

## Public Web pilot

The fixed [public questions](https://github.com/RustXNG/RustXNG/blob/v1.7.0/bench/quality-questions-100-2026-12.json) and [URL scorer](https://github.com/RustXNG/RustXNG/blob/v1.7.0/tools/reference_urls.py) come from RustXNG. The set has 65 English and 35 Japanese queries. Only the public query and the limit went to each search tool. The parent scored URL matches. These questions are already public and [overlap with RustXNG's documentation catalog](https://github.com/RustXNG/RustXNG/blob/v1.7.0/README.md). Treat this as a diagnostic workload.

Each client ran the published order once with default provider settings, one outstanding request per arm and a 1.2 second pause between calls. The arms started about 0.6 seconds apart and progressed independently. Provider budgets and backoff stayed enabled. No cache prefill, restarts or retries by the evaluator. The paired queries were not synchronized to the same instant.

| Web arm | Hit@1 | Hit@5 | English / 65 | Japanese / 35 | Empty / 100 | MRR@5 | Time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| LocalSearch search_web, balanced | 2 | 2 | 0 | 2 | 98 | 0.02000 | 11.509 / 1,274.687 |
| RustXNG search, standard | 27 | 32 | 24 | 8 | 47 | 0.29083 | 12.562 / 1,900.774 |

LocalSearch alone hit two questions and RustXNG alone hit 32. The observed Hit@5 gap was −30 percentage points (95% interval −40 to −20). **Every response** had a partial flag or at least one unresponsive engine. No MCP call returned a tool error. A separate LocalSearch probe recorded errors on five providers, and a transport check returned a DNS resolution failure. This does not identify the cause of every miss. The large number of empty responses makes the low median times unsuitable for a speed claim. Repeat with working public providers, recording per-engine availability and paired timing, before making a ranking decision.

Exa declined the initial public request for lack of credits. There is no Exa score. Tavily and the consumer search interfaces of ChatGPT and DeepSeek were not measured. Archived vendor scores were excluded. No subscription, billing or deployment changes were made.

## Independent offline pilot

A separate author without the code or earlier fixtures prepared 40 fictional Japanese and English documents, ten answerable questions per language direction and ten unrelated questions. Fourteen bodies exceeded 250 characters. The input was sealed outside the checkout. Each answer was verified to occur in exactly one body. The scorer alone held the judgments. Web access was disabled. No question or document went to an external search provider.

LocalSearch indexed title, body and opaque source ID using `admin_index_document`, then used `search_local` with `mine=true`. RustXNG used `clean`, `local_only`, zero external engines and a ready local index. A separate Python Tantivy 0.27.0 adapter built a schema-4 index with pretokenized fields and 300-character snippets. It mapped each opaque ID to a distinct path on one reserved example host. The [upstream schema](https://github.com/RustXNG/RustXNG/blob/v1.7.0/src/localindex/schema.rs) and [tokenization](https://github.com/RustXNG/RustXNG/blob/v1.7.0/src/localindex/tokenizer.rs) informed the adapter. RustXNG's native crawler and indexer were not run. Exact equivalence is unverified. A separate title lookup control found all 40 documents first on both engines. That confirms reachability only.

Four passes alternated call order by question and pass. Ranks, result counts and literal answer matches were stable. Quality counts each question once. Excerpt@5 requires the expected source and the literal answer in its snippet. Neither tool errored.

| Positive questions | Hit@1 / 40 | Hit@5 / 40 | Same / 20 | Cross / 20 | Excerpt@5 | MRR@5 | Time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| LocalSearch | 23 | 36 | 20 | 16 | 33 | 0.69167 | 1.787 / 2.668 |
| RustXNG, compatible index | 8 | 8 | 8 | 0 | 8 | 0.20000 | 0.856 / 1.362 |

- LocalSearch alone hit 28 at five, RustXNG alone hit zero. Difference +70 points (95% interval +55 to +82.5). For answer-bearing excerpts the paired counts were 26 and one, difference +62.5 points (+45 to +77.5).
- English Hit@5 was 19/20 versus 6/20. Japanese Hit@5 was 17/20 versus 2/20. LocalSearch returned partial leads for 3/10 unrelated questions. RustXNG returned none. There was no final-answer abstention test.
- First pass versus later passes took 2.031 / 2.799 versus 1.753 / 2.468 ms for LocalSearch and 0.911 / 1.813 versus 0.841 / 1.306 ms for RustXNG. These are repeated requests within a running process.
- The small balanced set, differing snippet lengths, single-host layout and non-native ingestion limit generalization. Repeat with native indexing. Retire the panel if used for tuning. Original documents, judgments and response bodies are excluded from GitHub, so exact independent replay of this panel is unavailable.

## Token accounting

Counts use compact UTF-8 JSON with Unicode preserved, original field order and ordinary encoding. The schema is the `tools/list` array once. **Data** counts one structured payload or the decoded text JSON when structured content is absent. **Result** counts the full MCP result object including any text and structured copies, excluding the outer JSON-RPC envelope. A client may expose fewer fields. The two columns overlap and must not be added.

| Arm | Data cl100k_base | Result cl100k_base | Data o200k_base | Result o200k_base |
| --- | ---: | ---: | ---: | ---: |
| LocalSearch Web, 100 | 621.5 / 792 | 1,298 / 1,643 | 594 / 768 | 1,229 / 1,584 |
| RustXNG Web, 100 | 156.5 / 465 | 345 / 990 | 157.5 / 467 | 344 / 987 |
| LocalSearch offline, 40 | 731 / 1,093 | 753 / 1,117 | 667 / 908 | 691.5 / 931 |
| RustXNG offline, 40 | 81.5 / 172 | 186 / 375 | 73.5 / 173 | 170 / 376 |

Counts are median / p95, first pass only. RustXNG returned zero results for 32/40 positive offline questions. Even on the eight questions both hit, median full results were 616 versus 374 tokens with o200k_base. For LocalSearch's **98 empty Web responses** the median full result still occupied 1,227 tokens. Investigate compact empty responses and selective diagnostics first. Preserve availability, error and retry signals.

| Tool definitions | Tools | cl100k_base | o200k_base |
| --- | ---: | ---: | ---: |
| LocalSearch, actual | 20 | 4,171 | 3,826 |
| RustXNG, actual | 4 | 8,342 | 8,639 |
| LocalSearch local search and document read, projected | 2 | 348 | 295 |
| Web search, page read and verify, projected | 3 | 1,287 | 1,208 |
| Both sets combined, projected | 5 | 1,633 | 1,501 |
| Web set plus local search and research, projected | 5 | 1,935 | 1,792 |

Only the first two rows are advertised interfaces. The remaining rows select existing definitions without changing the product. Tool count alone is a poor proxy. R3.3 requires a deployed, usable interface. Total tokens per supported correct answer require actual model usage and grading of final answers.

## Sites deployment readiness

Five fresh source archives used cached packages and a placeholder project identifier. All passed offline setup, Sites packaging, migration parity and simulated identity and tool discovery. Median combined time was 4.855 seconds (range 4.560–5.581). Packaging alone had a median of 0.674 seconds. These are host-side checks. This initial pilot had **zero live Sites trials**. It could not establish installation success or time.

Phase 1 must record eligibility, initial instruction, elapsed time including approvals, manual interventions, owner-only access, independent storage, plugin connection and actual search, extraction and verification. Use a newly authorized private instance only. An installation failure stays in the denominator.

## Reproduce the public measurements

Use a fresh checkout and `npm run setup`. The optional runner uses Python 3.12 with `tiktoken==0.14.0` in a separate environment. The first tokenizer load may retrieve public encoding tables. To count LocalSearch schemas without using search providers run

```sh
python3 benchmarks/phase0.py --schemas
```

For the public pilot, review source policies and limits. Keep the verified RustXNG release executable, published question file and scorer linked above outside the checkout. Use the exact unmodified files and LF endings. The runner checks pinned digests before launching either arm. It uses the upstream scoring module and emits aggregate counts only. The pilot contacts public providers and can consume provider quotas. It is excluded from normal setup and CI.

```sh
python3 benchmarks/phase0.py --public-web \
  --rustxng ../pilot/rustxng \
  --questions ../pilot/quality-questions-100-2026-12.json \
  --reference-urls ../pilot/reference_urls.py
```

The runner reports the same protocol as the recorded pilot. Timing and live results will vary. A transport or protocol failure that prevents paired completion stops the run. Do not publish a partial run as a full evaluation.
