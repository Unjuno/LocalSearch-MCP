# Isolated MCP evaluation

Use only with an authenticated account and disposable, authorized inputs.
The administrative tool admin_index_document reserves the exact title
`LocalSearch evaluation v1` and source `urn:localsearch:isolated:v1`.
Omit key and expected_revision. Pass a JSON string in body. Confirm the
version supports this protocol before sending data. Older versions treat
the envelope as an ordinary document.

- Select a panel number from 0 through 5. Use one writer and one owner per
  panel during measurement. Different owners cannot read each other's rows,
  but an FTS table shares its corpus statistics across owners of that panel.
- Use `{"panel":0,"op":"count"}` to check the slot is empty.
- Use `{"panel":0,"op":"load","docs":[["1","Title","Text."]]}`.
  Limit batches to 60 documents and 30000 UTF-16 code units of JSON.
  Supply unique IDs and check n and ready after each batch. Inserts are
  atomic per document. A batch may partially complete. Retry identical
  inputs before proceeding. Keep relevance labels outside the service.
- Use `{"panel":0,"op":"run","total":1,"questions":["What is the title?"]}`.
  At most ten questions per request. Each row gives first ID, pre-alignment
  ID, ranked IDs, lookup count, optional proposal, citation spans, truncation,
  gaps and status. Offsets are UTF-16 code units, end exclusive. A matching
  quote does not establish semantic correctness. Truncation suppresses
  delivery. This batch path assumes frozen documents and omits the ordinary
  interactive session's final concurrent-update check.
- After measurement use `{"panel":0,"op":"clear"}` and confirm n is zero.
  This deletes the caller's evaluation rows for the selected slot only.
  Never overlap clearing, loading and evaluation on a slot.

## Session evaluation criteria

Freeze the document insertion order, panel membership and lookup budget.
Run paired queries before and after each candidate. Compare the full ranked
ID sequence, prior proposals and every prior citation, including UTF-16
offsets. Check new proposals against separate answers outside the index.
A document label alone cannot certify an answer.

- Complete answer: the requested value or action is correct and covers the
  requested scope. Count abstentions in the denominator.
- Evidence support: evaluate the cited text in its source context, including
  constraints, exceptions and disagreements. Score this independently from
  whether every requested fact was supplied.
- Literal fidelity: compare the cited range to the original source. This
  detects stale offsets, but does not check meaning.
- Record the number of internal queries separately. The conditional
  verification pass shares the five-query, twenty-document budget.

The fallback in lib/claim.ts applies only to unresolved, single-role
requests. The same classifier maps the question and source sentences to
predicate, object, qualifiers and expected/observed answer forms. It reuses
the bilingual concept scanner and predicate groups. A heading may supply
an omitted object. A predicate and value must still be present in the
supporting sentence. Keep adjacent mandatory restrictions with the quote.
Ambiguous matches are withheld. This lexical classifier has limited
vocabulary and cannot rule out unrecognized conditions. Report results on
new questions separately from those used to extend the classifier.

## Index version 13 and session evidence

Use the existing local installation or its existing authenticated Site. A
feature rebuild is needed for old rows. The owner-scoped pending count and
rebuild mechanism handle this incrementally. Recreate disposable panels
after a feature version change. Ordinary indexed documents remain intact.

### Implementation map

| Responsibility | Code | Acceptance checks |
| --- | --- | --- |
| Subject, aliases and time | lib/semantic-index.ts, lib/fields.ts | Same write marker, condition and original offsets, update and deletion, owner isolation |
| Supplemental retrieval | lib/session-index.ts, lib/session-contract.ts | Bound queries, owner filter, no displacement of returned results |
| Value and scope | lib/session-plan.ts, lib/resolve.ts | Exact attributed spans, all requested fields, abstention under ambiguity |
| Coverage and conflict | lib/support.ts | Keep cited groups, track both sides, preserve adjacent exceptions and UTF-16 positions |
| MCP delivery | lib/bridge.ts, lib/panel.ts | Validate dependencies, suppress incomplete session output, separate evaluator tables |

Semantic metadata uses reserved field terms. The primary FTS tokens and
lengths are unchanged. A bounded per-document packet tracks claims,
explicit alias references, antecedents and stated applicability. The
recording timestamp and revision come from the current source row. A
cold packet is derived from the same document. No historical version
archive, automatic authority scoring or causal inference is provided.

The supplemental pass keeps the original ranking fixed, prioritizes missing
roles over disputed roles, and can use a field search with reciprocal rank
fusion of exact entity matches. It shares the session budget. Entity
postings cannot supply a new document outside the current retrieval scope.
Claims from different applicability scopes must not be joined.

The optional session.support object contains groups of role-level
observations, missing roles, conflicts and bounded quotations. The four
states distinguish support, refutation, both, and unknown. Greedy weighted
coverage with a redundancy penalty favors distinct facts. Related exceptions
travel with the source. The default limit is six spans and 1250 UTF-16 code
units. A partial or truncated result cannot establish completeness. Inspect
the primary source before relying on any provisional answer. These signals
are lexical and uncalibrated. Treat a gap in coverage as uncertainty.

### Efficient verification

Use the focused semantic-index, resolve, support and session-plan tests for
local iteration and npm test plus npm run typecheck for integration.
For frozen panels, keep both captures, the manifests and any answer key
outside this repository. Each JSONL line must contain one ordered response
batch, in panel order. Each manifest is a JSON object with docs (ordered
triples of string source ID, title, original body) and qs (ordered questions).
Never place private evaluation inputs or outputs in commits.

Run the paired offline gate with the same ordered manifests used to submit
both runs. It rejects changed ranked IDs, altered prior proposals, changed
citation text or coordinates, new truncations and length mismatches. The
gate cannot infer whether a new answer is true, or confirm that a caller
submitted the same queries to both versions. Independently check each new
answer, the applicability of its cited evidence, and missing exceptions.

```sh
python benchmarks/external/session_gate.py /path/before.jsonl /path/after.jsonl /path/panel-*.json
```
