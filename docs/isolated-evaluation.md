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
