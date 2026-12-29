import type { Sections } from "./extract";
// D1 slots 0..127 are search results. Snapshots occupy 128..383. Reads never refresh TTL.
export const BODY_SLOTS = 256,
  BODY_BYTES = 192 * 1024,
  BODY_TTL = 900_000;
export type Snapshot = {
  source: string;
  title: string;
  text: string;
  retrieved_at: string;
  content_hash: string;
  format: string;
  sections: Sections;
  kind: "page" | "publisher_index" | "author_abstract";
  version_source?: string;
};
export function lifetime(headers: Headers) {
  const cc = headers.get("cache-control") ?? "";
  if (
    /\b(?:no-store|no-cache|private)\b/i.test(cc) ||
    headers.has("set-cookie") ||
    headers.get("vary")?.includes("*")
  )
    return 0;
  const seconds = cc.match(/(?:^|[, ])max-age\s*=\s*"?(\d+)/i)?.[1];
  const age = Number(headers.get("age") || 0) * 1000;
  const expires = Date.parse(headers.get("expires") || "");
  const max =
    seconds !== undefined
      ? Number(seconds) * 1000 - age
      : Number.isFinite(expires)
        ? expires - Date.now()
        : BODY_TTL;
  return Number.isFinite(max) ? Math.max(0, Math.min(BODY_TTL, max)) : 0;
}
export async function bodyKey(owner: string, url: string) {
  const b = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify(["body-1", owner, url])),
    ),
  );
  return {
    slot: 128 + b[0],
    key:
      "snapshot:" +
      Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""),
  };
}
export async function snapshot(db: D1Database, owner: string, source: string) {
  const { slot, key } = await bodyKey(owner, source);
  const raw = await db
    .prepare(
      "SELECT payload FROM web_cache WHERE slot=? AND key=? AND expires>?",
    )
    .bind(slot, key, Date.now())
    .first<string>("payload");
  if (!raw) return null;
  const page: Snapshot = JSON.parse(raw);
  return page.source === source ? page : null;
}
export async function remember(
  db: D1Database,
  owner: string,
  page: Snapshot,
  ttl: number,
) {
  const { slot, key } = await bodyKey(owner, page.source);
  const data = JSON.stringify(page);
  if (!ttl || new TextEncoder().encode(data).length > BODY_BYTES) {
    await db
      .prepare("DELETE FROM web_cache WHERE slot=? AND key=?")
      .bind(slot, key)
      .run();
    return false;
  }
  await db.batch([
    db
      .prepare("DELETE FROM web_cache WHERE slot>=128 AND expires<=?")
      .bind(Date.now()),
    db
      .prepare(
        "INSERT INTO web_cache(slot,key,expires,payload) VALUES(?,?,?,?) ON CONFLICT(slot) DO UPDATE SET key=excluded.key,expires=excluded.expires,payload=excluded.payload",
      )
      .bind(slot, key, Date.now() + ttl, data),
  ]);
  return true;
}
