# Validation record

Review date: 2026-12-29 (JST). Linux x86-64, Node.js 24.24.0, Node SQLite
with FTS5, npm lockfile. Package installation used the local npm cache without
network. Startup tests used new temporary state and independent SQLite
connections. No production configuration or personal data was used.

| Check | Result / scope |
|---|---|
| npm ci --offline, typecheck, build | Pass in fresh source checkout with cached packages |
| Local HTTP | Actual loopback JSON-RPC, 17 tools, bearer authorization, denied forged identity and browser Origin |
| Initial indexes | Six original project guides and 36 navigation metadata records; no preexisting user documents |
| Persistence | Registered synthetic document retained across server restart; duplicate registration idempotent |
| Sites packaging | Source manifest, independent D1 migration parity, ESM entry, split chunks and notices |
| Sites authorization | Two simulated user scopes, missing identity rejected and cross-owner private document read refused |
| Web evidence pipeline | Mock public provider, DNS, robots and page responses; search, extract and quote/hash match, no network |
| Local outbound guard | Default Web disabled; rejection tests for private IPs, HTTP and custom ports |
| Live Sites, live plugin and Web provider | Not tested; approval required for any live Site changes. Provider terms/availability and real D1 migration need verification |
| Performance | See [local retrieval, catalog and mock-provider measurements](performance.md). No production score attributed to this release |

This is a review version, without a final license. Do not infer live availability
or complete security from the development checks.
