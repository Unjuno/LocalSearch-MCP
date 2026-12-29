// Scheduled refresh is deliberately separate from ordinary Web search.
// Source IDs are stable database keys. A new URL must get a new ID.
// No user URL, query, document text or incoming headers become fetch input.
import { article, guideOwner, Input } from "./core";
import { ORIGIN_GAP, ORIGIN_MAX, PAGE_MAX, quota } from "./budget";
import { byteText, checkDns, digest, publicUrl, reserve, robotsAllows } from "./web";
import { emptySections, parseHtml } from "./extract";
import { getManaged, putManaged, touchManaged } from "./managed";

export const primarySources = [
  {
    id: "python-ja",
    title: "Python チュートリアル 入門編",
    source: "https://docs.python.org/ja/3/tutorial/introduction.html",
    language: "ja",
  },
  {
    id: "sqlite",
    title: "SQLite transactions",
    source: "https://www.sqlite.org/lang_transaction.html",
    language: "en",
  },
  {
    id: "go",
    title: "Go tutorial: Getting started",
    source: "https://go.dev/doc/tutorial/getting-started",
    language: "en",
  },
] as const;
type Source = (typeof primarySources)[number];
export const primaryIds = primarySources.map((entry) => entry.id);
const subject: Record<Source["id"], RegExp> = {
  "python-ja": /\bpython\b/i,
  sqlite: /\btransactions?\b/i,
  go: /\bgo\b/i,
};
type Status = "created" | "updated" | "unchanged" | "skipped" | "failed";
type Result = {
  id: string;
  status: Status;
  document_id?: number;
  revision?: number;
  reason?: string;
};
const interval = 60 * 60 * 1000;
const restricted = /\b(noindex|noarchive|nosnippet|none|noai)\b/i;

function etag(raw: string | null) {
  return raw && /^(?:W\/)?"[!#-~]{0,240}"$/.test(raw) ? raw : null;
}
function lastModified(raw: string | null) {
  if (!raw || raw.length > 64) return null;
  const date = new Date(raw);
  return Number.isFinite(date.getTime()) && date.toUTCString() === raw ? raw : null;
}

async function syncOne(
  db: D1Database,
  owner: string,
  entry: Source,
  request: typeof fetch,
): Promise<Result> {
  const { id, source, title } = entry;
  const key = "primary:" + id;
  const failed = (reason: string): Result => ({ id, status: "failed", reason });
  const skip = (reason: string): Result => ({ id, status: "skipped", reason });
  const old = await getManaged(db, owner, key);
  if (old && Date.now() - old.checked < interval) return skip("recent");
  const url = publicUrl(source);
  if (url.protocol !== "https:" || url.search || url.href !== source) return failed("policy");
  const originKey = "origin-" + (await digest(url.hostname)).slot;
  if (!(await quota(db, "page", PAGE_MAX, 0)).remaining) return skip("budget");
  if (!(await reserve(db, originKey, ORIGIN_MAX, ORIGIN_GAP))) return skip("pacing_or_budget");
  try {
    await checkDns(url, request);
  } catch {
    return failed("dns_check");
  }
  if (!(await reserve(db, "page", PAGE_MAX, 0))) return skip("budget");

  const signal = AbortSignal.timeout(7000);
  async function send(target: URL, headers: Record<string, string>) {
    const response = await request(target, {
      headers: { "User-Agent": "LocalSearchMCP/0.0.0", ...headers },
      method: "GET",
      redirect: "manual",
      credentials: "omit",
      signal,
    });
    if ([403, 429, 503].includes(response.status)) {
      const retry = response.headers.get("retry-after") ?? "";
      const wait = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
      const minimum = response.status === 403 ? interval : 60_000;
      const delay = Math.max(minimum, Number.isSafeInteger(wait) ? wait : 0);
      await db
        .prepare("UPDATE web_quota SET last=max(last,?) WHERE engine=?")
        .bind(Date.now() + delay, originKey)
        .run();
    }
    return response;
  }

  const robot = await send(new URL("/robots.txt", url), { Accept: "text/plain" });
  if (robot.status === 200) {
    const policy = await byteText(robot, 128 * 1024);
    // A crawler delay cannot be assumed to fit a bounded tool invocation.
    if (
      /^\s*<(?:!doctype|html)\b/i.test(policy) ||
      policy.split(/\r?\n/).some((line) => {
        const delay = /^\s*crawl-delay\s*:\s*([^#]*)/i.exec(line)?.[1];
        return delay !== undefined && Number(delay) !== 0;
      }) ||
      !robotsAllows(policy, url.pathname)
    )
      return failed("robots");
  } else {
    await robot.body?.cancel();
    if (robot.status !== 404) return failed("robots");
  }

  const headers: Record<string, string> = { Accept: "text/html" };
  const tag = etag(old?.etag ?? null);
  const modified = lastModified(old?.modified ?? null);
  if (tag) headers["If-None-Match"] = tag;
  if (modified) headers["If-Modified-Since"] = modified;
  const response = await send(url, headers);
  const blocked =
    restricted.test(response.headers.get("x-robots-tag") ?? "") ||
    /\b(no-store|private)\b/i.test(response.headers.get("cache-control") ?? "");
  if (blocked || ![200, 304].includes(response.status)) {
    await response.body?.cancel();
    return failed(blocked ? "policy" : "http_" + response.status);
  }
  if (response.status === 304) {
    if (!old || !(tag || modified)) return failed("invalid_304");
    if (!(await touchManaged(db, owner, key, old.revision))) return failed("conflict");
    return {
      id,
      status: "unchanged",
      reason: "not_modified",
      document_id: old.id,
      revision: old.revision,
    };
  }
  if (!/^text\/html(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel();
    return failed("unsupported_type");
  }
  const html = await byteText(response, 1536 * 1024);
  if (/<meta\b[^>]*(?:noindex|noarchive|nosnippet|none|noai)[^>]*>/i.test(html))
    return failed("policy");
  const { content, title: heading } = parseHtml(html, url, emptySections());
  if (
    content.length < 120 ||
    content.length > 30000 ||
    /[\u0000\ufffd]/.test(content) ||
    /(?:access denied|too many requests|verify (?:you are|you're) human|just a moment|captcha)/i.test(
      heading,
    ) ||
    !subject[id].test(heading + " " + content)
  )
    return failed("unexpected_content");
  const doc = article({ title, body: content, source });
  const stored = await putManaged(
    db,
    owner,
    key,
    doc,
    {
      etag: etag(response.headers.get("etag")),
      modified: lastModified(response.headers.get("last-modified")),
    },
    old?.revision ?? 0,
  );
  if (stored.status === "conflict") return failed("conflict");
  return { id, status: stored.status, document_id: stored.id, revision: stored.revision };
}

// The caller must enforce owner authentication and the outbound-Web switch.
export async function refreshPrimary(
  db: D1Database,
  owner: string,
  args: Record<string, unknown>,
  request: typeof fetch = fetch,
) {
  if (!owner || owner === guideOwner || Object.keys(args).some((k) => k !== "id"))
    throw new Input("Invalid refresh request");
  const selected = primarySources.filter((e) => args.id === undefined || e.id === args.id);
  if (!selected.length) throw new Input("Unknown primary source");
  let external_requests = 0;
  const counted: typeof fetch = (input, init) => {
    external_requests++;
    return request(input, init);
  };
  // At most three independent origins. Each commits separately so a failed
  // refresh leaves that source's last indexed version intact.
  const results = await Promise.all(
    selected.map(async (entry) => {
      try {
        return await syncOne(db, owner, entry, counted);
      } catch {
        return { id: entry.id, status: "failed", reason: "refresh_failed" } as Result;
      }
    }),
  );
  return {
    results,
    changed: results.filter((x) => x.status === "created" || x.status === "updated").length,
    unchanged: results.filter((x) => x.status === "unchanged").length,
    skipped: results.filter((x) => x.status === "skipped").length,
    failed: results.filter((x) => x.status === "failed").length,
    external_requests,
  };
}
