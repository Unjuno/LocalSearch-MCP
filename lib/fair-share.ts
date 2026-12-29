// These are advisory choices only. Atomic per-engine reserve() remains the
// authority on monthly limits, concurrent requests and upstream backoff.
export type Usage = {
  engine: string;
  month: string;
  count: number;
  last: number;
};
type Policy = { interval: number; monthly: number };
type Main = "mwmbl" | "freeserp" | "wiby" | "purili";
export function scarceRoute(
  usage: Usage[],
  policies: Record<Main, Policy>,
  now: number,
  japanese: boolean,
  specialist: boolean,
) {
  const month = new Date(now).toISOString().slice(0, 7);
  const record = (id: string) => usage.find((r) => r.engine === id);
  const used = (id: string) =>
    record(id)?.month === month ? record(id)!.count : 0;
  const available = (id: Main) => policies[id].monthly - used(id);
  const eligible = (id: Main) =>
    available(id) > 0 && now - (record(id)?.last ?? 0) >= policies[id].interval;
  if (
    ["mwmbl", "freeserp"].some(
      (id) => used(id) < policies[id as Main].monthly * 0.9,
    )
  )
    return;
  const general = (["freeserp", "mwmbl"] as const).filter(eligible);
  // Prefer the multilingual index on Japanese queries. Otherwise distribute
  // remaining requests in proportion to available capacity.
  const score = (id: Main) =>
    available(id) +
    (id === "freeserp" ? (japanese ? 12 : specialist ? -3 : 3) : 0);
  general.sort((a, b) => score(b) - score(a));
  const selected: Main[] = [];
  if (eligible("purili") && (!japanese || !general.length || specialist))
    selected.push("purili");
  else if (general.length) selected.push(general[0]);
  else if (eligible("purili")) selected.push("purili");
  if (
    eligible("wiby") &&
    (!selected.length ||
      (selected[0] === "purili" &&
        available("wiby") >
          Math.min(available("freeserp"), available("mwmbl")) * 0.7))
  )
    selected.push("wiby");
  return {
    selected,
    backup: ([...general, "purili"] as Main[]).find(
      (id) => eligible(id) && !selected.includes(id),
    ),
  };
}
