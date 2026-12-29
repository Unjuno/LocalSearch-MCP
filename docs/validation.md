# Validation record

Initial offline review date: 2026-12-29 (JST). Linux x86-64, Node.js 24.24.0, Node SQLite
with FTS5, npm lockfile. Package installation used the local npm cache without
network. Startup tests used new temporary state and independent SQLite
connections. No production configuration or personal data was used.

| Check | Result / scope |
|---|---|
| npm ci --offline, typecheck, build | Pass in fresh source checkout with cached packages |
| Local HTTP | Actual loopback JSON-RPC, 20 tools, bearer authorization, denied forged identity and browser Origin |
| Initial indexes | Six original project guides and 36 navigation metadata records; no preexisting user documents |
| Persistence | Registered synthetic document retained across server restart; duplicate registration idempotent |
| Sites packaging | Source manifest, independent D1 migration parity, ESM entry, split chunks and notices |
| Sites authorization | Two simulated user scopes, missing identity rejected and cross-owner private document read refused |
| Web evidence pipeline | Mock public provider, DNS, robots and page responses; search, extract and quote/hash match, no network |
| Local outbound guard | Default Web disabled; rejection tests for private IPs, HTTP and custom ports |
| Index maintenance | Disposable v1 upgrade and batched backfill, revision conflict, update and deletion, scope and restart passed |
| Primary refresh | Three simulated publishers, 304 validators, unchanged text, changed text and failure retention passed. The live local attempt stopped at DNS checks for all three sources |
| Live Sites, live plugin and Web search provider | See [P0 follow-up](p0-results.md) for a separate authorized private deployment, migration, fresh tool discovery and quote checks |
| Performance | See [current ranking comparison](indexing.md) and [earlier measurements](performance.md). No production score attributed to this release |

This is a review version, without a final license. Do not infer live availability
or complete security from the development checks.
