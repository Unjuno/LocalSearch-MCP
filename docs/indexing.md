# Persistent local retrieval

日本語の要点

- `admin_index_document` に同じ `key` を指定すると、文書IDを保って更新します。新規作成に限定する場合は `expected_revision` に 0 を指定し、以降は `read_document` が返す版番号を指定します。競合した場合は再読込してください。
- 旧版のDBを開く前にバックアップを取り、移行後は `admin_reindex` を残り0件まで実行します。旧索引は作業中も検索できます。
- `search_local` は原則として従来の上位3件を維持します。空き枠と、4・5位のうち語の一致が弱い末尾に、日英の概念を照合した候補を追加します。結果は原文で確認してください。
- 収集処理は利用者が明示的に有効化します。対象はPython日本語版、SQLite、Goの指定ページ各1件です。収集が失敗すると前回の本文が残るため、最新の情報か確認してください。

## Owner operations

Use the local client with the running server, or call the same tools on
your own authorized Sites instance. The source argument is a label or
HTTP(S) URL. Importing a document never fetches the URL.

```sh
npm run mcp -- index_stats
npm run mcp -- admin_reindex
npm run mcp -- admin_index_document '{"key":"manual-note","expected_revision":0,"title":"Weather","body":"Hourly weather observations are in the appendix.","source":"Sample note"}'
npm run mcp -- search_local '{"query":"天気","mine":true,"limit":5}'
```

Omit the key for the original deduplicating insert. Stable keys contain
1–100 ASCII letters, digits, dots, underscores or hyphens. Reuse the key
to replace a document. Include the revision returned by `read_document`
for stale-write detection. A zero revision means create only. A missing
revision allows an update of the current record. A conflict needs a fresh
read. An identical document keeps its revision and postings.

A write marker ties one conditional insert or update to its FTS5 entry and
title and body term frequencies in a single database batch. The marker is
cleared before commit. Managed records retain only the current text.
`admin_remove_document` accepts an owned document ID and removes its text
and both sets of postings. A future sync may recreate a removed public page.

Back up the database before opening an old installation. Local schema
version 2 adds columns and tables, leaving v1 documents in place. Sites uses
the two matching Drizzle migrations. When `index_stats.pending_reindex`
is positive, repeat `admin_reindex` until `remaining` is zero. Each call
processes at most eight records. FTS5 stays available during backfill.
Changes to tokenization or concept IDs require a feature-version increment
and backfill. Keep the database, its sidecars and owner token private.

## Optional public refresh

Review the publishers' terms first. Local outbound requests are off by default.
With the owner's permission, run `npm start -- --web`, then use one of the following
in another terminal with the same local state directory and port.

```sh
npm run mcp -- admin_sync_primary '{"id":"sqlite"}'
npm run sync:primary
npm run sync:primary -- --watch
```

The first command checks one page. The second checks all three. The watcher
runs immediately, then every six hours after completion until stopped. Sites
supports explicit authenticated MCP refreshes. There is no background
scheduler inside the Worker. Neither installation nor a search starts a sync.

`index_stats.primary_sources` lists the reviewed URLs. Extend the list and
its subject checks in `lib/primary.ts` only after reviewing the new source.
Assign a new ID when the URL changes. Arbitrary URLs, links discovered in
pages, private search terms, stored private text and client credentials
are excluded from the refresh request. Public DNS checks, publisher robots
rules, size bounds, origin pacing, quotas and cache restrictions apply.
The collector accepts HTML and does not follow redirects. It checks each
stored page at most once per hour after success. HTTP 304 avoids fetching
the body when a valid ETag or modification time is available. A 200 response
with the same normalized extracted content leaves the revision unchanged.
Failures retain the old document. Check per-source status before relying on
freshness. A successful run can include skips. A watcher prints counts only.

## Ranking choices

The default `auto` retains the lexical FTS5 ranking for a query with no
usable translation. A scoped presence check skips absent terms in longer
FTS queries without removing them from the coverage denominator. During
backfill the full clauses are used. `ranking: "classic"` disables translated
results. Scores from the two lists have different scales. Use the returned
order and read the source text.

The field index stores token frequencies and 621 bilingual concept IDs.
The original dictionary has 2,466 explicit Japanese and English surface forms
plus regular English plurals. Longest matching phrases map to sparse concepts
without a model download or an external inference call. This is a finite
lexicon. It cannot resolve every ambiguity or translate arbitrary sentences.
The script heuristic uses kana or Han characters and can misclassify mixed
documents and other languages.

BM25F normalizes title and body counts by their respective mean field lengths.
Title weight is 3, body weight 1. Length normalization uses 0.35 and 0.70
respectively, with a single saturation of 1.2 after combining the fields.
For concepts, the body length ratio is capped at four to limit the penalty
on long passages that tokenize into both unigrams and bigrams.
The scorer computes document frequency over the selected owner and guide
scope. When the private collection contains the other script, the default
uses BM25F to score concept matches in both languages. If literal retrieval
found nothing and the query has three or more lexical anchors, the default
requires two different matching concepts for a suggestion. It
preserves the leading three lexical results and fills vacancies. A trailing
run below 25% lexical coverage at positions four and five may move down to
make room. High-coverage hits stay ahead. Lexical matches retain their
original excerpts. Concept excerpts use a dense window in the original
text. Offsets are UTF-16 code units with an exclusive end. `sufficient`
describes literal overlap only. Inspect `read_document` before citing.

## Measurements

Baseline [72656e0](https://github.com/Unjuno/LocalSearch-MCP/commit/72656e0d2614204c90c75df31817810fea0d16c7).
The candidate was frozen before scoring the last panel. Each checkout ran
with a new database and independent owner credentials on loopback, Web off.
The harness registers the same ordered documents using MCP and passes only
the question and retrieval options to search. It keeps relevance judgments
and answer labels in the parent process. Four sequential passes rotate the
order of the rankers, one request at a time, with `mine=true` and five
results. Each question counts once. Hit@5 requires the expected document
in the first five. Excerpt@5 also requires the literal answer in its returned
snippet. The harness checks snippet offsets against `read_document`. An
agent must still interpret the evidence before answering.

All tables below use Linux x86-64 on a shared AMD EPYC 9V74 VM, clock
unavailable, Node 24.24.0, ICU 78.3, SQLite 3.54.1 with FTS5. Times are
median and p95 in milliseconds for authenticated HTTP including JSON,
excluding registration and the follow-up read. Scheduling, compilation
and caching affect timing. Ablations share the candidate connection, so
database adapter changes also affect comparisons to the baseline.

### Development and regression checks

An early merged scorer improved overall recall but reduced same-language
Hit@5 on panel A from 39 to 38. An initial fallback on panel B returned
an extra weak suggestion for an unrelated question. Both informed changes
and became development data. The final candidate protects the leading
literal hits, limits promotion and checks for stronger evidence when the
literal search is empty. Neither panel is independent evidence now.

| Previously seen questions | Old Hit@5 | Default Hit@5 | Gained / lost | Old median / p95 | Default median / p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bilingual A, 80 | 39 | 64 | 25 / 0 | 2.620 / 4.704 | 2.336 / 4.250 |
| Bilingual B, 80 | 22 | 41 | 19 / 0 | 2.042 / 3.660 | 1.742 / 3.149 |
| CPython development, 132 | 92 | 92 | 0 / 0 | 2.079 / 3.145 | 1.728 / 2.480 |
| CPython regression, 396 | 291 | 291 | 0 / 0 | 1.938 / 3.117 | 1.866 / 2.886 |

Both builds returned empty lists for 5 of 12 unrelated questions on A
and 8 of 16 on B. The CPython 3.12.16 standard-library proxy used 528
documents. On its development split, lexical BM25F alone hit 89 of 132,
concept-only BM25F hit 24, and always adding the two signals hit 86.
Those rankers are restricted to offline experiments. The default keeps
lexical search for this monolingual workload.

The additional postings have a cost. During the 396-question run, registering
the 528 documents individually took 1.176 / 3.181 ms per document on the
baseline and 1.438 / 2.511 ms on the candidate (median / p95). Logical
database size after loading increased from 1,048,576 to 2,793,472 bytes
including schema and guides, excluding WAL. This small benchmark does not
establish large-corpus scaling or live Sites latency.

### Final isolated panel

A separate author without access to the code or prior examples made 80
fictional documents, 80 positive questions and 20 unrelated questions.
There were 20 positive questions in each combination of Japanese or English
question and source language. Each had one expected source and a unique
literal answer in the supporting body. The input was sealed outside the
repository. No retrieval changes followed this run.

| Mode | Hit@1 / 80 | Hit@5 / 80 | Same / 40 | Cross / 40 | Excerpt@5 / 80 | MRR@5 | Empty on unrelated / 20 | Median / p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous checkout | 40 | 40 | 40 | 0 | 40 | 0.50000 | 10 | 2.310 / 3.697 |
| Lexical BM25F | 40 | 40 | 40 | 0 | 40 | 0.50000 | 10 | 1.100 / 2.220 |
| Concept BM25F only | 41 | 67 | 35 | 32 | 67 | 0.63667 | 7 | 0.978 / 1.638 |
| Always add both scores | 44 | 62 | 40 | 22 | 62 | 0.62000 | 2 | 1.087 / 1.803 |
| Default | 42 | 66 | 40 | 26 | 66 | 0.61542 | 10 | 1.693 / 2.962 |

The default gained 26 hits at five, 26 answer-containing excerpts and
two hits at one, with no paired losses on these measures. Both Japanese
and English queries went from 20 to 33 hits at five out of 40 each. Only
two cross-language hits ranked first. The concept-only arm found one more
document overall but lost five same-language hits. The default preserved
the previous 40. No arm marked an unrelated query sufficient. The default
still returned partial matches on ten of them. Empty results, lexical
coverage and the correctness of an answer are different measures.

Results apply to this fixed panel. Its equal language mix and short documents
can make it easier than real user requests. Do not use this number as Web
search accuracy or compare it to public scores for other engines. The test
used no production data, live Sites instance or external search provider.
A separate opt-in live refresh attempt stopped during DNS validation for
each of the three URLs. Simulated publisher responses exercised insertion,
conditional refresh, text replacement and failure retention.

### Run your own comparison

Build both checkouts first with `npm run setup`. Put the trusted prior
checkout in a sibling directory called `baseline`. In the candidate run

```sh
python3 -I -S benchmarks/stdlib.py | node benchmarks/retrieval.mjs dev ../baseline --ablate
python3 -I -S benchmarks/stdlib.py | node benchmarks/retrieval.mjs final ../baseline
```

For a new independent test, pipe your own JSON to the same runner using
`final ../baseline --ablate`. Use the [retrieval schema](performance.md#repeat-locally)
and set each query's optional `group` to `same` or `cross`. The extra ranking
modes require the offline ablation environment set by the runner. They
are excluded from the ordinary tool schema. Keep inputs, judgments and
raw responses outside your source tree. Only aggregates are recorded here.
Exact replay of the private panels requires their original inputs.
