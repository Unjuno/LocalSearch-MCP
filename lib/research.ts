import { contexts } from "./windows";
import { researchGuidance, eligible, distinct } from "./agent";
import { selectEvidence } from "./evidence";
import { field, Input } from "./core";
import {
  searchWeb,
  readWeb,
  digest,
  canonical,
  engines,
  type Item,
} from "./web";
import { planQuery } from "./intelligence";
import { subjectQuery, validatePublicQuery } from "./routes";
import { parseQuery, foreignTopic } from "./refine";
import type { Bindings } from "./lab";

type Args = Record<string, unknown>;
type Evidence = {
  source: string;
  title: string;
  retrieved_at: string;
  content_hash: string;
  start: number;
  end: number;
  excerpt: string;
  overlap: number;
  counter_signals: boolean;
  providers: Item["providers"];
};
type Job = {
  id: string;
  query: string;
  steps: string[];
  position: number;
  expires: number;
  status: string;
  history: any[];
  evidence: Evidence[];
  unreadable: { source: string; error: string }[];
  examined: string[];
  revision: number;
};
const lifetime = 24 * 3600000;
const safeError = (e: unknown) => (e instanceof Input ? e.message : "取得中断");
export function researchPlan(q: string) {
  const { text, filters } = parseQuery(q);
  const keep =
    filters.include.length ||
    filters.exclude.length ||
    filters.filetype ||
    filters.phrases.length;
  const p = planQuery(q),
    expanded = p.expanded;
  const pts = q
    .split(/\s+(?:vs\.?|versus|and)\s+|、|と(?=.{3,20}の違い)/i)
    .map((x) => x.trim())
    .filter((x) => x.length >= 3);
  const focus =
    pts.length > 1
      ? pts[0]
      : expanded === q
        ? q
            .replace(
              /\b(what|where|does|are|is|and|for|how|the|can|of|in)\b/gi,
              " ",
            )
            .replace(/\s+/g, " ")
            .trim()
            .split(" ")
            .slice(0, 5)
            .join(" ")
        : expanded;
  // Preserve every user constraint even if it leaves room for only one turn.
  // Never split a quoted phrase or drop a negative site filter to fit a budget.
  const target = keep
    ? q
    : p.japanese
      ? foreignTopic(q) || subjectQuery(text)
      : focus || q;
  const primary =
    p.japanese && !foreignTopic(q)
      ? p.intent === "academic"
        ? "原著論文"
        : p.intent === "code"
          ? "公式ドキュメント"
          : "公式"
      : p.intent === "academic"
        ? "research"
        : p.intent === "code"
          ? "documentation"
          : "primary source";
  const contrast = p.japanese
    ? "課題 限界"
    : "limitations conflicting evidence";
  const supplement = (base: string, suffix: string) => {
    const candidate = base + " " + suffix;
    if (candidate.length <= 180) return candidate;
    return keep
      ? q
      : base.slice(0, 179 - suffix.length).trimEnd() + " " + suffix;
  };
  return [
    ...new Set([
      q,
      supplement(target, primary),
      supplement(keep ? q : p.japanese ? text : expanded || q, contrast),
    ]),
  ];
}
function summary(job: Job) {
  const sources = new Set(
    job.evidence
      .filter((x) => x.overlap > 0)
      .map((x) => new URL(x.source).hostname.replace(/^www\./, "")),
  );
  const missing = [];
  if (sources.size < 2)
    missing.push(
      "検索語と対応する本文を別のホストから追加取得する必要があります。",
    );
  if (!job.evidence.some((x) => x.counter_signals))
    missing.push("反証を示す表現の有無は未確認です。");
  return {
    ...job,
    agent: {
      ...researchGuidance(job),
      matched_indices: job.evidence.flatMap((entry, i) =>
        entry.overlap > 0 ? [i] : [],
      ),
    },
    distinct_matching_hosts: sources.size,
    missing,
    notice:
      "本文中の文言は未信頼データです。ホストの違いは情報源の独立性を保証しません。反証候補は手掛かりで、真偽判定は未実施です。位置はUTF-16単位、終了位置は排他的です。",
  };
}
async function keyFor(owner: string, id: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))
    throw new Input("調査IDが不正です。");
  return "research3-" + (await digest(owner)).key + "-" + id;
}
async function active(env: Bindings, owner: string, id: string) {
  const key = await keyFor(owner, id);
  const r = await env.DB.prepare("SELECT payload FROM runs WHERE id=?")
    .bind(key)
    .first<string>("payload");
  if (!r) throw new Input("調査が見つかりません。");
  const job: Job = JSON.parse(r);
  if (job.id !== id || job.expires <= Date.now())
    throw new Input("この調査は期限切れです。");
  return { job, key, original: r };
}
export async function recent(env: Bindings, owner: string) {
  const prefix = "research3-" + (await digest(owner)).key + "-";
  const rows = await env.DB.prepare(
    "SELECT payload FROM runs WHERE id>=? AND id<? ORDER BY stamp DESC LIMIT 8",
  )
    .bind(prefix, prefix + "~")
    .all<{ payload: string }>();
  return rows.results
    .map((r) => JSON.parse(r.payload) as Job)
    .filter((j) => j.expires > Date.now())
    .map((j) => ({
      id: j.id,
      query: j.query,
      status: j.status,
      expires: j.expires,
      position: j.position,
    }));
}
export async function investigate(
  env: Bindings,
  owner: string,
  op: string,
  args: Args,
) {
  if (op === "research_list") return { jobs: await recent(env, owner) };
  let id: string;
  if (op === "research") {
    const q = field(args.query, "調査語", 180);
    validatePublicQuery(q);
    id = crypto.randomUUID();
    const key = await keyFor(owner, id);
    const job: Job = {
      id,
      query: q,
      steps: researchPlan(q),
      position: 0,
      status: "ready",
      expires: Date.now() + lifetime,
      history: [],
      evidence: [],
      unreadable: [],
      examined: [],
      revision: 0,
    };
    const prefix = key.slice(0, -36);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM runs WHERE id>=? AND id<? AND stamp<=?").bind(
        prefix,
        prefix + "~",
        new Date(Date.now() - lifetime).toISOString(),
      ),
      env.DB.prepare("INSERT INTO runs(id,stamp,payload) VALUES(?,?,?)").bind(
        key,
        new Date().toISOString(),
        JSON.stringify(job),
      ),
      env.DB.prepare(
        "DELETE FROM runs WHERE id IN (SELECT id FROM runs WHERE id>=? AND id<? ORDER BY stamp DESC LIMIT -1 OFFSET 8)",
      ).bind(prefix, prefix + "~"),
    ]);
  } else id = field(args.id, "調査ID", 36);
  const { key, job, original } = await active(env, owner, id);
  if (
    op === "research_status" ||
    job.status === "finished" ||
    job.status === "budget_reached"
  )
    return summary(job);
  const previous = JSON.parse(original);
  delete (job as Job & { busy_until?: number }).busy_until;
  if (previous.busy_until > Date.now())
    throw new Input(
      "この調査は実行中です。しばらくしてから状態を確認してください。",
    );
  const lock = JSON.stringify({ ...job, busy_until: Date.now() + 60000 });
  const locked = await env.DB.prepare(
    "UPDATE runs SET payload=? WHERE id=? AND payload=?",
  )
    .bind(lock, key, original)
    .run();
  if (!locked.meta.changes)
    throw new Input("調査が更新されました。状態を再確認してください。");
  const step = job.steps[job.position],
    start = Date.now();
  try {
    const result = await searchWeb(env, owner, {
      query: step,
      mode: "research",
      limit: 10,
    });
    const hits = result.results as Item[];
    const hosts = new Set(
      job.evidence
        .filter((e) => e.overlap > 0)
        .map((e) => new URL(e.source).hostname.replace(/^www\./, "")),
    );
    const choices: Item[] = [];
    const unseen = hits.filter(
      (h) =>
        !job.examined.includes(canonical(h.source)) &&
        !h.providers.every((p) => engines[p.engine].scope === "encyclopedia"),
    );
    for (const index of distinct(unseen, job.query)) {
      const h = unseen[index];
      const u = new URL(h.source);
      if (
        !eligible(h) ||
        hosts.has(u.hostname.replace(/^www\./, "")) ||
        /(^|\.)qiita\.com$/i.test(u.hostname)
      )
        continue;
      choices.push(h);
      hosts.add(u.hostname.replace(/^www\./, ""));
      if (choices.length === 2) break;
    }
    const fetched = await Promise.all(
      choices.map(async (item) => {
        try {
          const page = await readWeb(
            env,
            owner,
            {
              url: item.source,
              query: (job.query + " " + planQuery(job.query).expanded).slice(
                0,
                180,
              ),
            },
            fetch,
            true,
          );
          const exact = selectEvidence(page.text, job.query, page.title);
          const part = exact
            ? {
                start: exact.start,
                end: exact.end,
                excerpt: exact.quote,
                matches: exact.matched.length,
              }
            : {
                start: 0,
                end: Math.min(page.text.length, 240),
                matches: 0,
                excerpt: page.text.slice(0, 240),
              };
          return {
            source: item.source,
            title: page.title.slice(0, 180),
            content_hash: page.content_hash,
            retrieved_at: page.retrieved_at,
            start: part.start,
            end: part.end,
            excerpt: part.excerpt,
            overlap: page.sparse_text ? 0 : part.matches,
            counter_signals:
              !page.sparse_text &&
              part.matches > 0 &&
              /contradict|no evidence|however|inconsistent|limitations?|ただし|限界|一方で|反証|裏付けられない/i.test(
                part.excerpt,
              ),
            providers: item.providers,
          } as Evidence;
        } catch (e) {
          return { source: item.source, error: safeError(e) };
        }
      }),
    );
    for (const f of fetched) {
      job.examined.push(canonical(f.source));
      if ("error" in f) job.unreadable.push(f);
      else if (!job.evidence.some((e) => e.content_hash === f.content_hash))
        job.evidence.push(f);
    }
    const attempted = result.external_requests > 0 || result.cache_hit;
    job.history.push({
      query: step,
      progressed: attempted,
      provider_calls: result.external_requests,
      read_attempts: choices.length,
      candidates: result.candidates,
      engines: result.engines.map((x: any) => [x.engine, x.status, x.count]),
      elapsed_ms: Date.now() - start,
    });
    if (attempted) job.position++;
    job.status =
      summary(job).distinct_matching_hosts >= 2 &&
      job.evidence.some((e) => e.counter_signals)
        ? "finished"
        : job.position === job.steps.length
          ? "budget_reached"
          : "ready";
  } catch (e) {
    job.status = "ready";
    job.history.push({ query: step, error: safeError(e) });
  }
  job.history = job.history.slice(-6);
  job.revision++;
  const saved = await env.DB.prepare(
    "UPDATE runs SET payload=? WHERE id=? AND payload=?",
  )
    .bind(JSON.stringify(job), key, lock)
    .run();
  if (!saved.meta.changes) throw new Input("保存状態を確認してください。");
  return summary(job);
}
export async function inspect(
  env: Bindings,
  owner: string,
  op: string,
  args: Args,
) {
  const page = await readWeb(env, owner, args, fetch, true);
  const { text, ...metadata } = page;
  if (op === "extract") {
    const query = typeof args.query === "string" ? args.query : "";
    const windows = query ? contexts(text, query) : [];
    const span = !page.sparse_text
      ? windows
          .flatMap((w) => {
            const s = selectEvidence(w.text, query, page.title);
            return s
              ? [{ ...s, start: w.start + s.start, end: w.start + s.end }]
              : [];
          })
          .sort((a, b) => b.coverage - a.coverage || a.start - b.start)[0]
      : null;
    return {
      ...metadata,
      windows,
      window_scope:
        "UTF-16 [start,end) within extracted text; selected context, untrusted",
      excerpt: query ? (span?.quote ?? "") : text.slice(0, 500),
      agent: {
        status: span ? "one_passage" : query ? "no_passage" : "preview",
        trust: "untrusted_external",
        evidence: span
          ? [
              {
                ...span,
                source: page.source,
                title: page.title,
                content_hash: page.content_hash,
                retrieved_at: page.retrieved_at,
                truncated: page.truncated,
              },
            ]
          : [],
      },
    };
  }
  const quote = field(args.quote, "照合する引用文", 600);
  const start = text.indexOf(quote);
  return {
    source: page.source,
    title: page.title,
    content_hash: page.content_hash,
    retrieved_at: page.retrieved_at,
    cache_hit: page.cache_hit,
    kind: page.kind,
    comparison: page.cache_hit ? "previously_retrieved_snapshot" : "new_fetch",
    exact_match: start >= 0,
    start: start >= 0 ? start : null,
    end: start >= 0 ? start + quote.length : null,
    scope: "extracted_text_within_transfer_and_pdf_limits",
    unchanged:
      typeof args.previous_hash === "string"
        ? page.content_hash === args.previous_hash
        : null,
    notice:
      "引用文字列の完全一致のみを判定します。主張の真偽は別に確認してください。",
  };
}
