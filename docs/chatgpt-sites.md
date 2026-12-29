# ChatGPT Sites deployment (private instance)

The portable repository is not a Site. This procedure requires the native
Sites integration and permissions to register and deploy a new owner-private
Site. Use its current documentation and tools. No preexisting Site identity,
owner ID, database or credentials are required by the source.

1. Run `npm run setup` from a fresh checkout. Confirm tests pass.
2. Register a new Site through the native integration. Preserve its new ID only
   in that private deployment checkout. Confirm that exactly the owner can access
   it. If the audience is uncertain, resolve it before deployment.
3. Build with `npm run build:sites -- --project-id <newly-returned-id>`.
   The command generates `.openai/hosting.json` with logical D1 binding DB,
   MCP capability and no R2. It rejects an incompatible existing manifest.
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
7. Use actual MCP tools: discover, list, index_stats, search_local,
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

## Verification status

The migration SQL, archive layout and Worker entry are validated offline. The
Sites gateway and D1 are simulated in tests; live deployment, runtime D1
migration, sign-in and plugin connection must be verified in the requesting
user's new Site. This review has not deployed or edited any live Site.
