# ChatGPT Sites deployment (private instance)

Zero-PC means the user supplies no runtime host. The agent builds in a managed
workspace. Sites runs the MCP handler and D1 stores the index and cache after
the build workspace closes. Any supported ChatGPT client can issue the request.
No client device check is needed. The root URL only reports service metadata.
Use the Site's own connected MCP plugin for searches.

The portable repository contains no deployed identity. This procedure requires the native
Sites integration and permissions to register and deploy a new owner-private
Site. Use its current documentation and tools. No preexisting Site identity,
owner ID, database or credentials are required by the source.

1. Run `npm run setup` from a fresh checkout. Confirm tests pass.
2. Register a new Site through the native integration. Preserve its new ID only
   in that private deployment checkout. Confirm that exactly the owner can access
   it. If the audience is uncertain, resolve it before deployment.
3. Build with `npm run build:sites -- --project-id <newly-returned-id>`.
   The command generates `.openai/hosting.json` with logical D1 binding DB,
   MCP capability and no R2. It accepts an ID-only manifest persisted by registration or the same
   complete manifest. A different ID, binding or extra configuration stops
   preparation without overwriting it.
   It builds an ESM fetch handler at `dist/server/index.js`, its sibling
   chunks and a copy of the manifest at `dist/.openai/hosting.json`.
   No network, source synchronization or deployment is performed by the script.
4. Use the native source helper to synchronize this source to the *new* private
   Site repository. Explicitly add the generated .openai/hosting.json only there;
   the portable repository ignores it. Include both schema migrations and their journal under `drizzle/`.
   Prepare the matching deployment artifact with the manifest, drizzle/ and
   dist/server/. Include the third-party notices if distributing build artifacts.
   Do not include runtime state, tokens, local databases, or prior Site history.
5. Use the supported owner-private save/deploy method. Poll until a terminal
   result. Check that the actual Site access policy is owner-only.
6. Sites creates a private MCP plugin when published with the MCP capability.
   Check whether it is installed/connected. If missing, follow the platform's
   plugin connection flow. No separate OAuth server or developer account is
   required by this source.
7. Confirm the plugin belongs to the newly registered Site. An old tool list
   may remain visible during refresh. Recheck in a fresh session if needed.
   Verify discovery, tool count, index_stats, search_local,
   search_catalog, and a public search_web question in research mode. Confirm
   thread/body citations with verify; do not report an extract as a semantic
   answer without reviewing it. Confirm private access and that the initial
   user-document count is zero prior to any user registration.

On an authorized upgrade, check `index_stats.pending_reindex` and run
`admin_reindex` until `remaining` reaches zero. For a new Site this should
already be zero. Only call `admin_sync_primary` on an explicit owner request.
The local watcher is a Node process and does not run inside this Worker.

## Identity boundary

`worker/sites.ts` trusts the Sites dispatch-authenticated, site-scoped
`oai-authenticated-user-id` header. The platform must authenticate and check
private Site access before forwarding. No first-caller owner assignment is
implemented. Distinct authenticated subjects are namespaced when indexing or
reading documents. The intentionally separate generic/local entry does not
trust that header, and requires verified AUTH and OWNER_SUBJECT. Never deploy
the Sites entry on an arbitrary public Worker or reverse proxy. Never relax
the audience to make MCP installation work.

## Lean profile

Set the non-secret Site variable `MCP_PROFILE` to `lean` before deploying a
new read-only search instance. Omit it for the default full profile. Upgrades
and environment changes apply only to explicitly authorized Sites. Validate
the resulting tool count after discovery refresh.

| Profile | Available operations |
| --- | --- |
| Full | Original 20 tools, including owner management and saved investigations |
| Lean local, no Web | `search_catalog`, `search_local`, `read_document`, `index_stats` |
| Lean with Web, including Sites | Those four plus `search_web`, `read_web_page`, `extract`, `verify` |

Only listed tools are callable. Search may initialize guides, cache public
responses or record usage. Local document search stays offline. Web queries
must be public. An administrator needs full mode to update the index.

In lean mode, decode the JSON string in `result.content[0].text`. No duplicate
`structuredContent` or output schema is supplied. Inputs keep the same names,
constraints and required fields. Web rows keep rank order, excerpts, attribution,
licenses and distinct provider URLs. A missing provider URL inherits the hit's
`source` and an omitted row `stamp` inherits `retrieved_at`. Timing, scoring,
planning and some quota details are omitted. Check partial status, failures,
retry times, `agent.evidence` and the original context before answering.
Use full mode for clients that require structured output.

## Optional compact output

Before deploying the new private Site, set the non-secret environment variable `MCP_PROFILE=compact`. The read-only tool set matches lean. Omit the variable to restore the default interface on the next deployment. Never copy an existing Site identity or storage. The separate adaptive search pilot is described in [the evaluation](adaptive.md).

Decode JSON as for lean. For a packed response use `expandCompact(toolName, data)` from [compact.ts](../lib/compact.ts) to recover the lean object. Without `compact_version` use the decoded object directly. Keep the original attribution, restrictions, untrusted-data warning and verification steps. Follow [results and limitations](adaptive.md) when interpreting the measurements.

## Verification status

The [P0 follow-up](p0-results.md) records a live owner-private installation,
real gateway calls and D1-backed retrieval. Offline tests still simulate
identity, denial and owner separation. Verify each new deployment independently.
