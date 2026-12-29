import { Input } from "./core";
export const VERSION = "0.0.0-review";
// Local ceilings only. No counter resets, no changes to upstream permissions.
export const PAGE_MAX = 3000,
  ORIGIN_MAX = 300,
  ORIGIN_GAP = 1800;
export const GENERAL_MAX = 1800;
export function resetUTC(at = Date.now()) {
  const now = new Date(at);
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
}
type Usage = { month: string; count: number; last: number };
export function allowance(
  row: Usage | null | undefined,
  max: number,
  gap: number,
  now = Date.now(),
) {
  const spent =
    row?.month === new Date(now).toISOString().slice(0, 7) ? row.count : 0;
  const remaining = Math.max(0, max - spent);
  const until = Math.max(
    remaining ? now : resetUTC(now),
    gap && row ? row.last + gap : now,
    now,
  );
  return {
    monthly: max,
    used: spent,
    remaining,
    reset_at: new Date(resetUTC(now)).toISOString(),
    retry_at: until > now ? new Date(until).toISOString() : null,
    retry_after_ms: until - now,
  };
}
export class Delay extends Input {
  constructor(
    public scope: string,
    public wait: ReturnType<typeof allowance>,
  ) {
    super(
      wait.remaining
        ? "本文取得の間隔または配信元の待機指示に達しました。"
        : "本文取得の利用上限に達しました。",
    );
  }
  details() {
    return {
      scope: this.scope,
      code: this.wait.remaining ? "pacing" : "monthly_budget",
      ...this.wait,
    };
  }
}
export async function quota(
  db: D1Database,
  name: string,
  max: number,
  gap: number,
) {
  const row = await db
    .prepare("SELECT month,count,last FROM web_quota WHERE engine=?")
    .bind(name)
    .first<Usage>();
  return allowance(row, max, gap);
}
