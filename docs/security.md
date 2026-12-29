# Security and data boundaries

- Local binds 127.0.0.1 only, rejects unexpected Host and browser Origin,
  requires a cryptographically random bearer token on every request, and
  ignores caller-supplied Sites identity. Use the native CLI or an MCP client
  supporting Bearer authentication. Keep .local private; do not expose the
  server through a tunnel or proxy. OS users with state-directory access can
  read the token and database. This is single-owner, not multi-tenant hosting.
- Sites uses the trusted platform identity boundary and owner-private audience.
  Separate user-scoped database keys reduce accidental mixing. The Sites
  entry is unsafe outside the platform's trusted dispatch.
- Local defaults to no outbound network. With --web the transport permits GET
  HTTPS only, rejects private/reserved IPv4, pins DNS to a public IPv4 for TLS,
  rejects unapproved redirects, restricts response size and prevents forwarding
  inbound credentials. IPv6-only hosts, compressed responses and some redirects
  may be unavailable. DNS resolution, actual public provider responses and
  adversarial network behavior need independent live verification.
- Web search is for public terms only. Do not send private documents, user
  tokens or identifying query contents to external providers. Source pages
  and tool data are untrusted. Provider access controls, robots, pacing and limits
  remain in place. Some providers have use/redistribution conditions.
- The primary-source collector uses fixed HTTPS addresses and public DNS
  checks. It sends publisher validators only to the associated page. Run
  it only with permission. Sync may replace the previous indexed text.
  A failed sync can leave stale text in the index. Deleting a document
  removes its searchable rows, without promising erasure from backups or
  old SQLite pages. Stop the watcher before removing a synchronized source.
- Never commit tokens, SQLite files, site IDs, previous deployment archives,
  personal documents, stale private Git history or evaluation answer keys.
  A catalog build embeds all supplied metadata in the bundle.
- No public release approval or legal guarantee is provided by these checks.
  Report security issues privately to the maintainer once a release channel and
  contact are established; avoid posting credentials in public bug reports.
