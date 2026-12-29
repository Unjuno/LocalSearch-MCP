# P0 follow-up · Running on Sites, Web search and tokens

[日本語](p0-results.ja.md) · [Revision 2.0](requirements.md) · [Initial pilot](phase-0.md) · [Paired run](https://github.com/Unjuno/LocalSearch-MCP/actions/runs/52485004474)

**2026-12-29 JST.** A new owner-private ChatGPT Site executed search, extraction and quote verification without a user-supplied computer or server. On the same Linux runner, LocalSearch reached the reference in the top five on 56/100 questions and RustXNG on 78/100. The ranker is unchanged. This update adds failure classification and an optional lean interface.

## 1. Why 98 responses were empty

A live public probe in the original environment produced `EAI_AGAIN` before HTTP at all five attempted providers. The previous implementation reported generic `Error`. Only a 36-entry starter catalog was available as fallback.

Replaying 100 public questions with a new database for each question and changing only the transport gave the following totals.

| Controlled condition | Candidates | Filtered out | Empty |
| --- | ---: | ---: | ---: |
| All DNS failures, starter catalog | 2 | 0 | 98 |
| All DNS failures, no catalog | 0 | 0 | 100 |
| Five synthetic rows from one provider, starter catalog | 502 | 0 | 0 |
| Five synthetic rows from one provider, no catalog | 500 | 0 | 0 |

The first condition failed 512 simulated requests and matched every original result count. An outage plus limited fallback suffices to reproduce the symptom. We cannot reconstruct each historical failure. Synthetic hits only test the retrieval path.

New reports distinguish resolution, connection, TLS, HTTP, backoff and response errors without arbitrary exception names or messages. No network policy or pacing changes. All 400 before/after checks of the diagnostic patch matched in rank order, snippets, candidates, exclusions and request counts.

## 2. Paired Web comparison with working egress

The [pilot commit](https://github.com/Unjuno/LocalSearch-MCP/commit/48ab0b2a3132161bd72af6e5c78fe60d40361ef5) has the same search implementation as the [baseline](https://github.com/Unjuno/LocalSearch-MCP/commit/3f2a0b8b788322f9f7deeb953b995f033f08e4cb). We verified digests of the [RustXNG v1.7.0 binary](https://github.com/RustXNG/RustXNG/releases/tag/v1.7.0), [public set](https://github.com/RustXNG/RustXNG/blob/v1.7.0/bench/quality-questions-100-2026-12.json) and [URL scorer](https://github.com/RustXNG/RustXNG/blob/v1.7.0/tools/reference_urls.py). Public questions overlap catalog coverage. We keep this diagnosis separate from independent evaluation.

- 17:49:17 to 17:57:17 JST. GitHub Actions Ubuntu 24.04 x86-64, Xeon Platinum 8370C 2.80 GHz, observed 3.547 GHz without clock locking, Node 24.22.3, SQLite 3.54.1, Python 3.12.16, tiktoken 0.14.0.
- Limit 5, batch 1 per product, 65 English and 35 Japanese questions. Authenticated loopback HTTP with a fresh connection per call for LocalSearch balanced, stdio for RustXNG standard. Fresh state, default engines and each product's built-in catalog.
- Alternating lead, median 600.147 ms start gap, maximum 600.731 ms, 1.2 seconds after both calls, zero harness retries. Time through JSON-RPC decoding, median / p95.

| Product | Hit@1 | Hit@5 | English @5 | Japanese @5 | MRR@5 | Empty | Partial or unresponsive | Time (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| LocalSearch full | 47 | 56 | 43/65 | 13/35 | 0.51033 | 0 | 74 | 4,001 / 5,112 |
| RustXNG | 69 | 78 | 51/65 | 27/35 | 0.72250 | 0 | 96 | 729 / 1,816 |

Zero tool errors on both sides. At five, 4 LocalSearch-only wins and 26 RustXNG-only wins give a difference of −22 percentage points (paired 95% interval −32 to −12). At one, 7 versus 29 gave −22 points (−33 to −11). We bootstrapped questions in pairs 20,000 times with seed 29122026. The intervals exclude time variation, source bias and transport differences.

LocalSearch had at least one successful general provider and an external result in the top five on all 100 questions. It issued 368 requests with zero cache hits. Mwmbl responded on 100 questions and returned candidates on 94. FreeSerp returned candidates on 53, no Web index on 26, timeouts on 11 and local rate limits on 10. RustXNG showed identifiable external contributors on at least 91 questions and only its document catalog on 6. Each product reports partial failures differently. R2.1, R2.2 and latency targets remain unmet. Japanese accounts for 14 of the 22 net misses. Next, separate missing candidates from ranking errors.

## 3. Live execution on a new private Site

Any client device qualifies. A managed environment built the source. The new Site allowed one owner, no groups and no external viewers. Its new D1 had seven tables. The full plugin exposed 20 tools with 6 guides, 0 user documents and 0 pending reindexes. The user had to supply no local process, code edits or external API keys.

- The full profile completed six calls covering index status, catalog and local search, Web research, extraction and verification. Git research returned five results and three passages. A secondary source at rank four passed quote and hash checks after refetching. The six calls took 17.137 seconds in total.
- Only this new Site was upgraded to lean. It retained six guides and zero user documents. An existing connection still showed the older definitions during refresh. A new session confirmed eight tools. Repeating the Git search used the cache with zero search provider requests. Page verification separately refetched the source.
- The first Python search issued seven requests, yielding five candidates and one passage. The catalog contributed the first URL. The agent read the [official page](https://docs.python.org/3/), extracted text and verified both the quote and the hash on refetch. Search took 5.224 seconds, extraction 0.639 and verification 0.995. A literal match alone cannot establish semantic support.

**R1.1 was demonstrated on one installation.** About 115 seconds elapsed from registration start to deployment and 382 seconds to the first verified quote, including concurrent work. The instruction-to-verification time was longer. The five-minute target, 95% repeatability and automated rollback remain unproven. The agent completed an ID-only manifest manually on the first build. The updated preparation script now handles that state directly while preserving any conflicting identity or extra settings.

### Separate replay of the 100 public questions on Sites

From 17:58:07 to 18:08:32 JST (624.488 seconds), a fresh eight-tool connection used balanced mode, limit 5, published order, batch 1, 1.2 seconds after completion and zero retries. Same question and scorer digests as above. Sites hardware and clocks were unavailable.

| Set | Hit@1 | Hit@5 | MRR@5 | Empty | Partial | Client median / p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All 100 | 52 | 64 | 0.56950 | 0 | 52 | 5,349.5 / 6,510 |
| English 65 | 38 | 50 | 0.66077 | 0 | 36 | 5,295 / 6,385 |
| Japanese 35 | 14 | 14 | 0.40000 | 0 | 16 | 5,692 / 6,735 |

There were 413 external requests, zero tool errors and zero cache hits. Every query had a successful general provider and an external candidate in the top five. Server latency was 4,857.5 ms median and 5,966 ms p95. With o200k_base the full result median / p95 was 1,218 / 2,259 tokens, total 140,319. Data alone was 1,164 / 2,195, total 134,824. Different clients, times and platforms prevent attribution of the eight-hit difference from the Linux run to lean mode.

## 4. Token efficiency

Counts use compact JSON with o200k_base. The data-only and full MCP result measures overlap. Both exclude outer JSON-RPC, connector-added fields and model reasoning.

| Measurement | Full | Lean | Scope |
| --- | ---: | ---: | --- |
| Tool array | 3,826 | 755 | Web enabled, 20 to 8 tools, 80.3% reduction |
| Tool array | 3,826 | 336 | Local only, 20 to 4 tools |
| 98 empty responses under DNS failure | 1,084 / 1,252 | 470 / 538 | Same-output projection, entire result median / p95 |
| 100 with one synthetic provider | 3,550 / 3,707 | 879 / 945 | Same measure |
| Live Git search, extract, verify | 9,500 | 4,768 | Projection of three observed full responses, entire results summed |
| Same Git task, data only | 4,575 | 4,432 | 3.13% reduction |

The projection retained five ordered sources, titles, snippets, three evidence records, answer and next actions. The 49.8% reduction includes eliminating the duplicate structured and text representations. Actual lean execution separately used 4,821 result tokens for Git and 3,239 for Python. Cache and content differed, so those calls cannot establish a matched reduction.

On the same Linux host, the Web pilot medians / p95 were 4,296 / 6,473 full result and 2,117.5 / 3,200 data-only for LocalSearch full, versus 1,320 / 2,339 and 631 / 1,143 for RustXNG. Tool arrays meet the numerical R3.3 target. Actual model input, strict budget compliance, total tokens and cost per supported answer and final answer quality are unverified.

## 5. Regression and data boundaries

A separate evaluator froze 24 fictional Japanese and English documents, 48 positive and 12 negative questions before inspecting the implementation. Baseline, full and lean ran four rounds on temporary databases, restarting, reading bodies and rotating order each round with zero outbound requests. Linux x86-64 shared VM, AMD EPYC 9V74 reporting about 2.596 GHz, Node 24.24.0, SQLite 3.54.1 FTS5, batch 1, limit 5, owned documents only, auto. Transport fixtures ran in the same environment.

- Across all 60 questions and four rounds, ordered hits, snippets, offsets and lexical flags matched. All 460 excerpts per arm matched the source body. Positive Hit@1 was 34/48, Hit@5 and literal answer in the target snippet 40/48, same-language Hit@5 24/24 and cross-language 16/24. Half the cross-language queries shared identifiers or names. Five of 12 negatives were empty and all 12 lacked lexical sufficiency. Answer quality and abstention need separate grading.
- Loopback HTTP median / p95 in ms was 1.524 / 2.667 baseline, 1.533 / 2.726 full, 1.519 / 2.560 lean. These small timing differences are inconclusive. The sum of search response text dropped from 59,904 to 53,344 tokens.
- Five rounds of four concurrent requests used two provider calls in fast and five in balanced before and after. Medians were 119 and 118 ms respectively. All 24 catalog navigation and five out-of-catalog checks passed.
- Public questions and scorer, private assessment material, credentials, databases and deployment identifiers stay outside the distribution. Checks cover diffs, bundles, unauthenticated rejection, simulated owner separation, restart persistence, failure handling and backoff. They cannot guarantee future performance or safety beyond this scope. Raw private inputs remain undisclosed.

## Reproduction

Use a clean checkout, Node 24, Python 3.12, tiktoken 0.14.0 and the original public question file outside the checkout. The first tokenizer load may download tables. Only the last command contacts search providers and consumes search budgets. Run it on Linux x86-64 with permission. The published branch pilot ran once on a dedicated push. Main uses manual dispatch only.

```sh
npm run setup
python3 benchmarks/lean.py --questions ../pilot/quality-questions-100-2026-12.json
python3 benchmarks/paired_web.py --public-web
```

The comparison runner downloads and checks the three pinned upstream files, sends public query text and limit only and reports aggregates. Live results will change. No existing deployment, personal data, licensing or outreach was changed.
