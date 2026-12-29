# Adaptive Web search and compact MCP

[日本語](adaptive.ja.md) · [Requirements](requirements.md) · [Prior measurement](p0-results.md)

**Decision on 2026-12-29 JST.** Main includes the optional compact transport. The [adaptive prototype](https://github.com/Unjuno/LocalSearch-MCP/tree/0102c48364960d0679f0f6380d12338b17ca9a62) remains separate. With the final dispatch policy, the two paired pilots scored 76 vs 77 and 79 vs 75. Both uncertainty intervals include zero. The full MCP result was smaller at the median, while data alone was larger than RustXNG and cold search was slower. On Sites the final retrieval policy reached 78/100. Against the earlier lean run, median result size improved from 1,218 to 926 tokens, but the upper tail rose from 2,259 to 2,414. The returned pages differed. There is no certification of superiority, universal absence of regressions or the 95% retrieval requirement.

## Using the options

On main, set `MCP_PROFILE=compact` before [deploying a new owner-only Site](chatgpt-sites.md) or run `npm start -- --web --compact` locally. The managed build produces the worker. Identity, database, Web calls, evidence retrieval and quote checking run on Sites. The user supplies no computer, runtime, Rust service or personal search history. Public terms only.

Only the [frozen trial source](https://github.com/Unjuno/LocalSearch-MCP/tree/0102c48364960d0679f0f6380d12338b17ca9a62) accepts `WEB_STRATEGY=adaptive` or the additional local flag `--adaptive`. Keep it isolated from production. It has extra wrong destinations under provider failure and a higher observed p95 response token count across live runs. The ranking and early-stop experiments are excluded from main.

Compact keeps the eight read-only tools with Web enabled. Parse the JSON text once. `compact_version: 1` means provider tuples carry the engine, rank and optional URL. Resolve shared attribution and licensing through `credits`. Provider objects can still occur. For extract, overlapping excerpts can share UTF-16 windows. Use [expandCompact](../lib/compact.ts) for the original lean fields and defaults. The encoder only returns a packed result if its JSON is shorter. Check eligibility, actual support, partial status and retry instructions. Never use early stopping as a validity signal.

## Reuse and controls

We reused the design of RustXNG v1.7.0 [symbol and project lookup](https://github.com/RustXNG/RustXNG/blob/v1.7.0/src/engines/doc_catalog.rs) and [explicit identifier resolution](https://github.com/RustXNG/RustXNG/blob/v1.7.0/src/engines/resolver.rs). This is an independent TypeScript implementation. The upstream executable runs only as a measured comparator. Its code, compressed index and benchmark judgments are absent from the deployment. No third-party project license was adopted.

Candidate sources include [public agencies](https://www.e-gov.go.jp/government-directory/ministries-and-agencies.html), [universities](https://www.janu.jp/link/), official statistical services, language manuals and developer references. The [Japanese directory](https://github.com/Unjuno/LocalSearch-MCP/blob/0102c48364960d0679f0f6380d12338b17ca9a62/lib/ja-authority.ts) includes 402 distinct URLs on 348 hosts. These are hints, with no evidence bodies. Their availability can change. Public identifiers have fixed destination hosts. A catalog-free build omits directory results. Explicit public identifiers remain available. Freshness, news and fast requests skip these lookups. Owner cache keys distinguish search strategies. Catalog labels do not replace retrieved titles.

## Paired Linux pilot

2026-12-29 JST. Same pinned [100 public questions and scorer](p0-results.md) as P0. Each pair ran on one Ubuntu 24.04 x86-64 runner with Node 24.22.3, SQLite 3.54.1, Python 3.12, tiktoken 0.14.0 and RustXNG standard. One question per engine at a time, alternating lead by 600 ms, 1.2 seconds between pairs, limit five, no harness retry. The two runs used separate machines and provider states. Timing starts at the MCP client and includes response decoding. The last two columns are o200k_base medians and p95. The MCP result includes envelopes within the tool result. Data counts decoded payload once. Neither represents billed model usage.

| Round and engine | Hit@1 | Hit@5 | EN/65 | JA/35 | Partial | Time ms | MCP result | Data |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [1](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52492791132) LocalSearch lean | 61 | 70 | 52 | 18 | 63 | 3092 / 4246.2 | 1182 / 2115 | 1129 / 2048 |
| [1](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52492791132) RustXNG | 69 | 79 | 51 | 28 | 99 | 711.9 / 1807.5 | 1311.5 / 2421 | 626.5 / 1184 |
| [2](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52494147637) LocalSearch compact | 62 | 69 | 49 | 20 | 74 | 395.5 / 3886.3 | 905.5 / 2053 | 853 / 1992 |
| [2](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52494147637) RustXNG | 69 | 78 | 51 | 27 | 96 | 734.6 / 1827.6 | 1315.5 / 2421 | 629.5 / 1184 |
| [3](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52495843182) LocalSearch compact | 63 | 70 | 47 | 23 | 74 | 380.4 / 3926.4 | 903 / 1946 | 850.5 / 1884 |
| [3](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52495843182) RustXNG | 65 | 75 | 50 | 25 | 98 | 697.4 / 2664.2 | 1314 / 2425 | 627.5 / 1186 |
| [4](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52497065729) LocalSearch compact | 65 | 76 | 53 | 23 | 70 | 2745.8 / 4229 | 870.5 / 2025 | 818.5 / 1969 |
| [4](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52497065729) RustXNG | 68 | 77 | 51 | 26 | 98 | 745.4 / 1761.2 | 1337.5 / 2423 | 640.5 / 1185 |
| [5](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52498407013) LocalSearch compact | 68 | 79 | 55 | 24 | 65 | 2601.1 / 4229.7 | 895 / 2413 | 842 / 2360 |
| [5](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52498407013) RustXNG | 66 | 75 | 50 | 25 | 98 | 720.4 / 1760.1 | 1330.5 / 2421 | 636 / 1184 |

Rounds four and five had the same balanced ranking and dispatch. Only research-mode manual extraction changed. Round four had 12 LocalSearch-only and 13 RustXNG-only hits within five. Round five had 15 and 11. The paired 95% intervals for LocalSearch minus RustXNG using 20,000 bootstrap draws were −11 to +9 and -6 to 14 points. These intervals exclude uncertainty due to time-varying providers and question selection. The repeated public set does not constitute 500 independent questions.

Sampled CPUs and clocks, unlocked, rounds one through five, EPYC 9V74 2.87 GHz, EPYC 9V74 3.70 GHz, Xeon Platinum 8573C 2.87 GHz, EPYC 7763 3.24 GHz, Xeon 6975P-C 3.51 GHz.

Partial means a provider limitation in LocalSearch or an unresponsive engine in RustXNG. Definitions differ. A partial reply may still contain the relevant URL. Check per-engine failures in the linked jobs. The prior [P0 run](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52485004474) scored 56/100 and 78/100 respectively.

1. A strong destination plus five live hits could stop all providers. This could drop specialist results.
2. We kept specialists running and allowed a single matching title or path among five distinct HTTPS results to stop slower general providers. This version lost eight English hits on Sites and gained two Japanese hits. FreeSerp was stopped on all eight losses. Provider drift and throttling prevent a causal estimate from a single run.
3. We required two distinct matches, kept a separate three-result threshold for strong navigation hints and added alternate language links and project indexes. Topic matching uses title and URL tokens. It makes no judgment on factual accuracy.

4. General English queries with no strong local destination or explicit encyclopedia request retain the slower provider. Manual-only evidence selection checks sentence boundaries, original offsets and identifiers before prioritizing definitions.

## ChatGPT Sites

A fresh owner-only Site using its own D1 database exposed eight tools, six guides and zero user documents. We exercised catalog search, local search, live Web calls, original-page reads and quote verification via the installed MCP plugin. Successive versions used the same isolated Site, distinct strategy cache keys and shared provider limits. No existing production instance was involved. Managed hardware and clock were unavailable. One request per step in public order with 1.25 s pacing, balanced mode, limit five. Times include gateway and tool overhead. No user runtime was needed.

The earlier [five-result lean trial](p0-results.md) reached 64/100. A new diagnostic with the prior code and **ten** results yielded 51 first, 65 within five and 66 within ten. Its latency was 5,021 / 6,428 ms. The wider response is unsuitable for a paired latency or token comparison.

| Round | Hit@1 | Hit@5 | EN/65 | JA/35 | Partial | Early | Requests | Time ms | MCP result | Data |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 66 | 77 | 57 | 20 | 38 | 23 | 399 | 4844 / 6117 | 964.5 / 2068 | 917 / 2009 |
| 2 | 64 | 71 | 49 | 22 | 36 | 80 | 401 | 1879 / 5117 | 915 / 2490 | 861.5 / 2437 |
| 3 | 67 | 75 | 50 | 25 | 43 | 73 | 395 | 2015.5 / 6421 | 912 / 2414 | 861.5 / 2361 |
| 4 | 68 | 78 | 54 | 24 | 39 | 52 | 397 | 3099.5 / 5672 | 926 / 2414 | 873 / 2361 |

One hundred questions per run. Early counts queries with at least one provider stopped. There were no empty results or tool errors. Round four had 0 cache hits and server time of 2545 / 5156 ms. Comparing the same 100 replies against their reconstructed lean objects, total MCP result tokens decreased from 145332 to 118181, with 100 smaller results. We checked decoded object equality including titles, ranks, snippets, attribution, licenses, evidence and next actions.

An immediate repeat of the final ten questions with unchanged inputs returned all 50 URLs in the same order. Cache hits rose from zero to ten, external requests fell from 42 to zero and latency changed from 2,025.5 / 5,002 to 477 / 548 ms. Two replies remained partial. This covers a short warm interval within the TTL. The fifth deployment changes manual passage scanning only, so the fourth run measures the final balanced search policy. Do not compare Sites numbers directly against RustXNG on a different host.

## Supported answers on Sites

We froze six public documentation tasks, their acceptable original hosts and the expected facts. This small demonstration was also used for debugging. Each task requested research with a five-result limit, then verified an available official quote and its content hash. We required a complete statement answering the question in context. The earlier code and round one produced zero qualifying automatic answers even though original quotes could match. Round two produced one. The agent followed the remaining five links, read each cached original via the Site, selected a relevant passage and verified it. All six then had direct support. These extra ten calls used 26,625 visible tokens. Round three's first research result was a cache hit and included an incomplete sentence. We do not use it for a cold comparison.

For the round-two recovery path we counted 40,127 tokens across six supported answers or about 6,688 per answer. This includes serialized tool names, arguments, result content, failed attempts and one 755-token schema per task. No conversation history, reasoning or final model response is included. Provider billing and total model usage are unavailable. RustXNG was measured for retrieval, with no comparable answer-level cost or accuracy run. R3.6 remains open.

Round four produced six qualifying answers and hash matches in 12 calls, with no search or page cache hits on the initial research reads. Each task used one primary read. Visible tool traffic totaled 8,904 tokens. Adding the same per-task schema gives 13,434, or 2,239 per supported answer (66.5% below the recovery path). Client time including the verification wait was 9,373 / 10,455 ms. This is a development comparison across two workflows on the same six tasks. The two runs had different cache conditions. It cannot establish a general improvement over RustXNG.

The final deployment repeated all six tasks with `fresh: true` on research. The six first reads were uncached and supplied the same six supported quotes as round four. There were 12 calls, zero errors, 8,909 tool-traffic tokens and 13,439 including definitions. That is approximately 2,240 per supported answer. Time including the verification wait was 8,850 / 9,961 ms. The private test Site and all account-specific identifiers stay out of this repository.

## Offline controls and leakage

- External replies held empty, 48 new destination tasks and 12 unrelated prompts. The frozen prior version got 0/48 and the first routing candidate 20/48 (Japanese 15/24, English 5/24) at both rank one and rank five. None of the 12 unrelated prompts returned a destination. The later replay kept 20 correct but increased incorrect nonempty destinations from one to three. Samples were hand-authored and target availability was unverified. These tests isolate directory behavior and do not establish live answer quality.
- On a separate synthetic manual set with 40 positives and 40 negatives, the old extractor produced 24 correct answers and 23 appropriate abstentions. Removing final verbs in round three lowered abstentions to 20. Restoring the query and limiting synonym recognition to anchored definitions restored 23, with no lost correct answers. This panel became a development control after that diagnosis.
- A further blind 64-item panel after the fix gave 26/32 correct answers (15 English and 11 Japanese) and 14/32 correct abstentions in both versions. Eighteen cases still yielded unsupported answers. No offset errors. Median / p95 for extraction and adjudication increased from 0.16 / 2.69 ms to 0.23 / 6.41 ms in a single pass before optimizing manual scans. A final change skipped duplicate or irrelevant passages and bounded the additional scan to manual headings. On the same 64-item replay with three warmups and 20 measured passes, the old extractor used 0.130 / 1.909 ms, the final one 0.088 / 0.956 ms. No answer, abstention or offset regressions were observed on either synthetic set. Repetition measures CPU work rather than new questions.
- Offline runs used Node 24.24.0, SQLite 3.54.1, x86-64 EPYC 9V74 at about 2.60 GHz, one case at a time. No outside requests and no project-specific state were needed.
- Two independently sourced service labels coincided with public query text during development. Labels now use the section followed by the publisher. Public queries, source titles and URLs can naturally overlap. Treat all public comparisons as development results. Only public search terms were sent to search providers. Private prompts stayed offline. Raw responses, answers, account data, project IDs, access material and deployment files were excluded from GitHub. Checks cover known strings and patterns, with no guarantee against every possible disclosure.

## Reproduction

In a clean checkout of the [frozen experiment](https://github.com/Unjuno/LocalSearch-MCP/tree/0102c48364960d0679f0f6380d12338b17ca9a62), on Linux x86-64 with outbound access and permission to send the public benchmark, run the commands below. Main has the compact transport and its offline checks. Run `npm test` after setup there. Setup and ordinary CI never initiate the Web pilot. The dedicated comparison branches used single-branch push triggers. Main retains manual dispatch.

```sh
npm run setup
python3 -m pip install tiktoken==0.14.0
python3 -B benchmarks/paired_web.py --public-web --adaptive
```

The harness verifies upstream digests, sends the public query and limit only, counts the actual compact response before decoding and reports aggregates. The runner does not measure answer synthesis or total model usage. Use [Revision 2.0](requirements.md) to judge remaining targets.
