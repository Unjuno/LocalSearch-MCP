// An existing wider search can satisfy a smaller limit. Reuse only full
// owner/query/mode/category digests. Never share Promises between Workers.
type SearchKey = { key: string; slots: number[] };
const marks = (count: number) => Array(count).fill("?").join(",");

export async function searchPayloads(db: D1Database, options: SearchKey[]) {
  // At most ten sizes * eight slots, ten exact keys and one timestamp.
  const slots = [...new Set(options.flatMap((x) => x.slots))];
  const keys = options.map((x) => x.key);
  const rows = await db
    .prepare(
      `SELECT key,payload FROM web_cache WHERE slot IN (${marks(slots.length)})
     AND key IN (${marks(keys.length)}) AND expires>?`,
    )
    .bind(...slots, ...keys, Date.now())
    .all<{ key: string; payload: string }>();
  return new Map(rows.results.map((row) => [row.key, row.payload]));
}

export async function waitForWider(db: D1Database, wider: SearchKey[], started: number) {
  if (!wider.length) return false;
  // Match the lease layout in single-flight.ts. Strictly increasing limits
  // prevent cycles. A collision alone never joins an unrelated request.
  const slots = wider.map((x) => 384 + parseInt(x.key.slice(-2), 16));
  const leases = wider.map((x) => "flight:" + x.key);
  const active = await db
    .prepare(
      `SELECT key FROM web_cache WHERE slot IN (${marks(slots.length)})
     AND key IN (${marks(leases.length)}) AND expires>?`,
    )
    .bind(...slots, ...leases, Date.now())
    .all<{ key: string }>();
  // Wait for the widest matching leader only. Waiting for smaller followers
  // as well would introduce a chain of extra polls after the leader finishes.
  const index = leases.findIndex((key) => active.results.some((row) => row.key === key));
  if (index < 0) return false;
  const check = db.prepare("SELECT slot FROM web_cache WHERE slot=? AND key=? AND expires>?");
  const deadline = started + 9500;
  for (let wait = 100; Date.now() < deadline; wait = Math.min(900, wait * 2)) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(wait, deadline - Date.now())));
    if (!(await check.bind(slots[index], leases[index], Date.now()).first())) break;
  }
  return true;
}
