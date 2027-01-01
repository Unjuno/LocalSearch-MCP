# LocalSearch MCP — public review candidate

Run a private Japanese and English search service directly on ChatGPT Sites.
An agent can follow [AGENTS.md](AGENTS.md) to deploy it, retrieve source
passages and verify quotations. A local installation is also available.

**Public review only:** the project license has not been selected. Public visibility
does not grant a license to use, modify or redistribute this source. This is not
a formal OSS release.

## Development policy

[Product requirements, Revision 2.0](docs/requirements.md) prioritize
deployment and execution on Sites, evidence quality and tokens per supported
correct answer. See the [Phase 0 measurements](docs/phase-0.md) for the
first comparison with RustXNG, its limits and the criteria for considering
an existing search backend. See the [P0 follow-up](docs/p0-results.md) for the live Sites trial and token counts. Model usage per supported answer remains unmeasured.

## Run inside ChatGPT Sites

The agent can deploy and run the service on a new private Site. You can use
any ChatGPT client with the required capabilities. You do not need to supply
a computer, keep a process running or operate a server.

Example instruction for an authorized deployment

> Set up https://github.com/Unjuno/LocalSearch-MCP as a new owner-private ChatGPT Site.
> Follow AGENTS.md, use a new independent database, keep existing Sites and
> personal data unchanged, and verify the actual MCP tools after deployment.

Use the native Sites integration. It must be available to the requester.
[Detailed Sites workflow](docs/chatgpt-sites.md) specifies registration,
owner-only access, the host manifest, migrations, build, and MCP connection.
The repository does not contain a Site ID or a deployment credential.

## Quick start: local machine

Requires Node.js 24+, npm, SQLite FTS5 (Node's built-in SQLite is used), and
package registry access on a fresh uncached machine. Tested on Linux x86-64.
Windows users can use WSL. No paid search or model API key is needed for the
local index.

```sh
npm run setup
npm start
```

In another terminal in the same checkout:

```sh
npm run mcp -- tools/list
npm run mcp -- index_stats
npm run mcp -- search_local '{"query":"初期索引"}'
npm run mcp -- search_catalog '{"query":"Python 日本語"}'
```

The server binds to loopback only. A random 256-bit bearer token and persistent
database are generated in ignored `.local/` at first startup. The CLI reads the
token itself. For another compatible HTTP MCP client, configure
`http://127.0.0.1:8765/mcp` and a Bearer token sourced from
`.local/owner.token` through that client's secret storage. Do not expose it.
See [security](docs/security.md). Stop with Ctrl+C. Restart preserves documents.
For an alternative isolated state directory and port, use
`LOCALSEARCH_STATE` and `LOCALSEARCH_PORT`.

By default no outbound Web is enabled locally. Explicitly enable it with
`npm start -- --web` after reviewing provider terms. Web tools may be partially
available; provider HTTP restrictions and usage limits are respected.

## Optional lean interface

For read-only search use `npm start -- --lean`. To enable public Web queries
explicitly, use `npm start -- --web --lean`. For a new private Site set
`MCP_PROFILE=lean` before deploying. See [tools and response format](docs/chatgpt-sites.md#lean-profile).
The default 20-tool interface is unchanged.

Set `MCP_PROFILE=compact` on a new private Site for reversible compression of lean results. Locally use `npm start -- --web --compact` for public search. Ranking is unchanged on main. See [the measured comparison and experimental search branch](docs/adaptive.md).

## Initial index and operation

- Six original bilingual project guides are indexed using SQLite FTS5 on the
  first local search or index status request. Repeated initialization is safe.
- A 36-entry original navigation catalog is bundled at build time. These are
  unverified descriptive URL labels, not page texts or a full Web index.
- `search_local` stays offline. The default selects FTS5 or a field-aware
  BM25F scorer with a local Japanese–English concept dictionary when the
  owner's collection contains the other script. Set `ranking` to `classic` for FTS5 alone.
  Excerpts span up to 190 UTF-16 code units.
  Use `read_document` and slice its body from `snippet_start` (inclusive)
  to `snippet_end` (exclusive) to recover the original excerpt without added
  ellipses. Coverage measures query-term overlap. Check context before citing.
  Natural questions can omit incidental body-only matches. Try a short
  keyword search when exploring partial matches.
- `search_catalog` searches the URL/title index without any network use.
- `admin_index_document` imports text the owner authorizes. `read_document`
  retrieves the registered body and source. An optional stable `key` enables
  updates. Check `index_stats.pending_reindex` after a schema upgrade.
- [Persistent indexing and measurements](docs/indexing.md) covers updates,
  deletion, backfill and opt-in public source refresh. The local watcher
  requires `npm start -- --web` and a separate `npm run sync:primary -- --watch`.
  No background fetch starts on installation.
- `search_web` integrates public search providers; research mode proposes
  text-grounded evidence. Verify original-page context and quote matching.
  An exact text match does not establish truth.

To extend the metadata index, put an array of objects with keys `source`
(normalized HTTPS URL), `title` (descriptive label), and `language` (ja/en)
in ignored `catalog.local.json`, then run `npm run build -- --catalog`.
The total catalog limit is 2,000 entries; input file maximum is 1 MiB.
Do not embed private material; custom catalog entries are compiled into the
bundle. The standard build uses only the starter list; `--empty-catalog`
builds without catalog records. Use `admin_index_document` for private text.

## Measurements

[Offline benchmark guide](benchmarks/external/README.md) (Japanese) covers pinned retrieval splits, overlap checks, independent questions, RustXNG comparisons and separate answer grading. No benchmark data is bundled.

[Performance and tradeoffs](docs/performance.md) covers local retrieval,
catalog latency and concurrent Web demands, including how to repeat the runs.

## Tests

```sh
npm run typecheck
npm test
```

The tests run without network, on fresh temporary SQLite and real loopback HTTP,
and simulate Sites identity. A live Sites deployment and real provider behavior
are separate acceptance tests. See [validation](docs/validation.md).

## License and dependencies

License pending owner decision. No redistribution permission is granted by this
review package. See [provenance](data/PROVENANCE.md),
[third-party notices](docs/third-party.md), and [security](docs/security.md).

### Local session evidence

Use `search_local` with a query prefixed by `/session `. Inspect `session.audit` for
independent evidence, stop and delivery states, gaps and revision-bound UTF-16
citation ranges. GROUP_INCLUDED means the proposed citation group is present,
not that the answer has been certified. Check the original passages. Search
remains local with up to five lookups and twenty distinct documents per call.
