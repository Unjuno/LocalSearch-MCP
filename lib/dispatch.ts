import type { Usage } from "./fair-share";
// For overlapping requests, wait once before sending. Never replace the
// atomic provider reservation. Long remote backoff and budgets stay binding.
const normal = ["mwmbl", "wiby", "freeserp", "wikipedia"] as const;
type Policy = Record<(typeof normal)[number], { interval: number; monthly: number }>;
export function dispatchDelay(usage: Usage[], policies: Policy, selected: string[], now: number) {
  const month = new Date(now).toISOString().slice(0, 7);
  const delays: number[] = [];
  for (const engine of normal) {
    if (!selected.includes(engine)) continue;
    const row = usage.find((x) => x.engine === engine);
    const cfg = policies[engine];
    if (row && ((row.month === month && row.count >= cfg.monthly) || row.last > now)) continue;
    delays.push(row ? Math.max(0, row.last + cfg.interval - now) : 0);
  }
  if (delays.length < 2 || delays.some(x => !x)) return 0;
  const wait = Math.max(...delays);
  return wait <= 2400 ? wait + 65 : 0;
}

type Attempt = {
  engine: string;
  report: { status: string; attempted: boolean; retry_at?: string | null; scope:string };
};
// If a concurrent search claimed every slot between preflight and the
// atomic reservation, retry unsent requests once at their permitted times.
export function retryUnsent(items:Attempt[],now:number) {
  const candidates=items.filter(x=>x.report.scope==="general"||x.engine==="wikipedia");
  if(!candidates.length||candidates.some(x=>x.report.attempted))return [];
  return candidates.flatMap(x=>{
    if (x.report.status!=="local_rate_limit"||!x.report.retry_at)return [];
    const t=Date.parse(x.report.retry_at)-now;
    if (!Number.isFinite(t)||t>2400)return [];
    return [{engine:x.engine,wait:Math.max(0,t)+65}];
  });
}
