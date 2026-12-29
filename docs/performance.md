# Retrieval and service measurements

For the newer field index and isolated bilingual evaluation, see [indexing](indexing.md).
This page records the preceding iteration.

Baseline [055d29f](https://github.com/Unjuno/LocalSearch-MCP/commit/055d29f506f5a945ce4072f9d79e6fd95b87a13b).
All timings below come from a local Linux x86-64 VM, AMD EPYC 9V74, clock
unavailable, Node 24.24.0, ICU 78.3, SQLite 3.54.1 with FTS5. CPU scheduling
and warmup affect timings. These runs use the portable repository only.
Live Web retrieval, Sites latency and answer correctness remain unmeasured.

## Registered document retrieval

Each version starts with a fresh database and its own loopback bearer credential.
The evaluator sends plain documents through `admin_index_document`, then
queries through `search_local` with `mine=true` and a limit of five.
Judgments remain in the parent process. It checks retrieved excerpts against
`read_document` and validates the new UTF-16 offsets. It alternates which
version runs first over four sequential passes. Quality counts each question
once. Latency includes authenticated HTTP, SQL, serialization and client JSON
parsing, excluding document registration and the separate verification call.

Hit@5 counts the expected document in the first five results. MRR@5 averages
reciprocal rank with misses scored zero. Excerpt@5 also requires the expected
literal answer inside the matching document's one 190-code-unit snippet.
This measures access to a passage. An agent must still check its meaning.
The unrelated-query measure counts empty result lists. Partial hits can be
useful leads and are not automatically incorrect answers.

### Fresh bilingual holdout

The second synthetic set was authored separately from the implementation,
without seeing the ranker or previous fixtures. The candidate was frozen
before scoring. Each of 60 fictional documents had a neutral source ID.
The 44 positive questions each had one expected document and a literal answer
unique to its body. A further 16 questions covered unrelated topics.

| Metric | Baseline | Candidate |
| --- | ---: | ---: |
| Hit@1 | 39/44 | 40/44 |
| Hit@5 | 44/44 | 44/44 |
| MRR@5 | 0.93939 | 0.95076 |
| Correct document and answer in first snippet | 21/44 | 32/44 |
| Excerpt@5, Japanese | 22/22 | 22/22 |
| Excerpt@5, English | 3/22 | 13/22 |
| Excerpt@5, total | 25/44 | 35/44 |
| Unrelated queries with no results | 0/16 | 4/16 |
| Median / p95, positive requests in ms | 2.147 / 3.339 | 2.146 / 3.296 |

Twelve questions gained an excerpt hit and two lost one. The net improvement
came from English. Japanese had no room for improvement on this measure in
this set. Rank changes were small, and overall latency was effectively flat.
English median latency increased from 1.921 to 2.121 ms. The lexical
`sufficient` flag stayed false on all 16 unrelated questions, but 12 still
returned candidates. Only 4 of 44 positives set that flag. It cannot be used
as a correctness label. Nine positive questions still needed more context.

The documents and questions share a single synthetic author for this set.
Treat the counts as descriptive, with possible topic and wording dependence.
The experiment does not establish performance on real queries or across languages.

### Separation checks

Neither synthetic set was read by the ranking implementation as evaluation
data. Evaluation documents were registered only in disposable databases.
The scorer stored judgments outside the checkout and transmitted only the
search text, result limit and scope with each search. Normalized full-query
and whole-document overlap checks found no matches in tracked files or
local and Sites JavaScript builds. The indexed bodies contained no entire
evaluation questions. This check cannot exclude paraphrase or conceptual overlap.
The original navigation fixture and its expected URLs are public development data.

### Earlier development runs

An independently authored bilingual synthetic set of 96 documents and 48
positive questions informed the second iteration through aggregate results.
Treat it as development data. Hit@5 stayed at 47/48, excerpt@5 increased from
18 to 31 (14 gains, one loss), and unrelated requests returning no results
increased from 0/12 to 10/12. A trial that weighted numeric and title cues
reduced excerpt hits to 28/48 and was discarded. The original public
24-query catalog fixture remains a regression check only.

An additional reproducible proxy comes from CPython 3.12.16 docstrings.
The first line becomes a query and is removed from the indexed body.
AST extraction excludes duplicate questions and bodies, exact names repeated in
the question, and full questions in any body. This approximates recovering
the API entry given its summary. Other entries can also be valid matches.
The development split used 132 queries. On the remaining 396, final
Hit@1 changed from 187 to 189 and Hit@5 from 290 to 291 (13 gains, 12 losses).
MRR@5 changed from 0.57365 to 0.58409. The median was 1.956 to 1.845 ms,
p95 2.971 to 2.784 ms. The first candidate had 292 Hit@5 matches. This split was also used to check the final change.
The final result is effectively flat for this corpus. Neither proxy supports
a comparison against Web engines.

## URL catalog

The bundled search path builds normalized title and URL postings once per
isolate. No query or result is cached in those postings. The timing script
compares exact output, including weights, on 88 synthetic inputs per size.
Then it alternates the versions for five rounds of 64 sequential inputs.
These are in-process searches, excluding HTTP. Numbers in milliseconds.

| Synthetic rows | Median before / after | p95 before / after | First call before / after |
| ---: | ---: | ---: | ---: |
| 36 | 0.149 / 0.009 | 0.296 / 0.034 | 1.28 / 1.52 |
| 2,000 | 7.565 / 0.119 | 12.745 / 0.460 | 6.61 / 11.15 |

First-call times are single observations. At 2,000 rows, the retained heap
estimate increased by about 1.4 MiB. Infrequently reused isolates may pay
the initialization cost without seeing the steady-state benefit.

## Concurrent Web search

One synthetic ten-result request leads three others by 15 ms. The followers
ask for six, three and one result. The transport is simulated with 75 ms
latency per call. Each batch uses a fresh in-memory SQLite database and
calls the bundled search function directly. Five batches per mode and version.

| Mode | Transport calls | Requests with results | Batch median in ms (range) |
| --- | --- | --- | --- |
| balanced, baseline | 9 | 2/4 | 2544 (2543–2545) |
| balanced, current | 5 | 4/4 | 118 (117–118) |
| fast, baseline | 2 | 1/4 | 80 (79–186) |
| fast, current | 2 | 4/4 | 120 (118–120) |

Waiting for a leading request can increase fast-mode latency. Reuse depends on
its finishing in time and producing a usable cached payload. Different owners,
queries, categories and explicit fresh requests cannot join this path. A smaller
leading request cannot satisfy a larger follower. Existing provider reservations
remain in force. This experiment does not predict live provider availability.

## Repeat locally

Use a trusted, separately built baseline checkout in the sibling directory
`../baseline`. Run `npm run setup` in both checkouts before comparison.
The first command needs CPython and an unmodified trusted standard library.
Counts depend on interpreter version and packaging. The small synthetic
timing workloads are public. Private bilingual questions and judgments
are excluded, so those exact measurements cannot be independently replayed.

```sh
python3 -I -S benchmarks/stdlib.py | node benchmarks/retrieval.mjs final ../baseline
node --expose-gc benchmarks/catalog-speed.mjs ../baseline
node benchmarks/concurrency.mjs ../baseline
```

For your own offline evaluation, pipe JSON to `benchmarks/retrieval.mjs`.
Use a `docs` array containing title, body and unique source, a `queries` array
with query, expected source, lang and optional literal answer, and an optional
`negatives` array with query and lang. Keep inputs outside the checkout. The
script prints aggregate metrics and a dataset hash, then removes temporary state
on normal completion or a handled failure. Never submit personal data as a benchmark.
