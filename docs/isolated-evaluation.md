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
