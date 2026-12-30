import { fieldSearch } from "./field-search";
import { localPassage, localPlan } from "./local-ranking";
import { jp, tokens, normalize, hasToken } from "./lexical";
export { tokens, normalize } from "./lexical";
import { indexStatements, fingerprint, featureVersion } from "./fields";
export function termList(s: string) {
  const t = Array.from(new Set(tokens(s, true)));
  if (t.length === 0 || t.length > 64)
    throw new Input("検索語を1〜64トークンにしてください。記号だけでは検索できません。");
  return t;
}
export function match(t: string[]) {
  return t.map((x) => '"' + x + '"').join(" OR ");
}
export const qualitySql =
  "SELECT rowid FROM quality WHERE quality MATCH ? ORDER BY bm25(quality, 3.0, 1.0), rowid LIMIT 10";
export class Input extends Error {}
export function field(v: unknown, name: string, max: number) {
  if (typeof v !== "string" || !v.trim() || v.includes("\0") || v.trim().length > max)
    throw new Input(name + "は1〜" + max.toLocaleString("en-US") + "文字で入力してください。");
  return v.trim();
}
export type Article = { title: string; body: string; source: string };
export function article(value: Record<string, unknown>): Article {
  const title = field(value.title, "タイトル", 160),
    body = field(value.body, "本文", 30000),
    source = field(value.source, "出典", 1000);
  if (/^[A-Za-z][\w+.-]*:/.test(source)) {
    let url;
    try {
      url = new URL(source);
    } catch {
      throw new Input("出典URLを確認してください。");
    }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
      throw new Input("出典は http(s) URL または資料名を指定してください。");
  }
  if (!hasToken(body + title)) throw new Input("索引に登録できる文字がありません。");
  return { title, body, source };
}
export const guides: Article[] = [];
export const guideOwner = "@local-guides-v1";
export async function insertDoc(db: D1Database, owner: string, doc: Article) {
  const { title, body, source } = doc;
  const digest = await fingerprint(doc);
  const writeId = crypto.randomUUID();
  const sql = "SELECT id FROM docs WHERE owner=? AND digest=?";
  const result = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        "INSERT INTO docs(owner,title,body,source,stamp,digest,write_id,content_hash) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(owner,digest) DO NOTHING",
      )
      .bind(owner, title, body, source, new Date().toISOString(), digest, writeId, digest),
    ...indexStatements(db, owner, writeId, doc),
    db.prepare(sql).bind(owner, digest),
  ]);
  return {
    id: result[result.length - 1].results[0].id,
    created: result[0].meta.changes > 0,
    title,
    source,
  };
}
export async function seed(db: D1Database) {
  const n = await db
    .prepare("SELECT COUNT(*) FROM docs WHERE owner=?")
    .bind(guideOwner)
    .first<number>("COUNT(*)");
  if (n !== guides.length) for (const doc of guides) await insertDoc(db, guideOwner, doc);
}
export async function removeDoc(db: D1Database, owner: string, id: number) {
  const res = await db.batch([
    db.prepare("DELETE FROM field_terms WHERE owner=? AND doc=?").bind(owner, id),
    db
      .prepare("DELETE FROM postings WHERE rowid IN (SELECT id FROM docs WHERE id=? AND owner=?)")
      .bind(id, owner),
    db.prepare("DELETE FROM docs WHERE id=? AND owner=?").bind(id, owner),
  ]);
  return { deleted: res[2].meta.changes === 1 };
}
export async function readDoc(db: D1Database, owner: string, id: number) {
  const d = await db
    .prepare(
      "SELECT id,title,source,body,stamp,revision,content_hash,owner=? AS guide FROM docs WHERE id=? AND owner IN (?,?)",
    )
    .bind(guideOwner, id, owner, guideOwner)
    .first();
  if (!d) throw new Input("指定された文書がありません。");
  return d;
}
export async function documents(
  db: D1Database,
  owner: string,
  before = Number.MAX_SAFE_INTEGER,
  scope = "all",
) {
  const rows = await db
    .prepare(
      "SELECT id,title,source,stamp,owner=? AS guide,substr(body,1,130) AS snippet FROM docs WHERE owner IN (?,?) AND id<? ORDER BY id DESC LIMIT 31",
    )
    .bind(
      guideOwner,
      scope === "guide" ? guideOwner : owner,
      scope === "mine" ? owner : guideOwner,
      before,
    )
    .all();
  return {
    documents: rows.results.slice(0, 30),
    more: rows.results.length > 30,
  };
}
type Row = Article & {
  id: number;
  stamp: string;
  guide: number;
  score: number;
};
export async function local(
  db: D1Database,
  owner: string,
  terms: string[],
  limit: number,
  mine: boolean,
  query = "",
) {
  const plan = localPlan(terms, query);
  // FTS5 prepares an iterator for every OR clause. Skip absent phrases
  // using the scoped term index. Retain inflection weights, order and the
  // full coverage denominator. An old index must use the complete query.
  let clauses = plan.query;
  if (clauses.length >= 5) {
    const found = await db
      .prepare(
        `SELECT q.value AS term FROM json_each(?) q
      WHERE EXISTS (SELECT 1 FROM docs WHERE owner IN (?,?) AND feature_version<?)
       OR EXISTS (SELECT 1 FROM field_terms WHERE owner IN (?,?) AND term=q.value)`,
      )
      .bind(
        JSON.stringify([...new Set(clauses)]),
        owner,
        mine ? owner : guideOwner,
        featureVersion,
        owner,
        mine ? owner : guideOwner,
      )
      .all<{ term: string }>();
    const known = new Set(found.results.map((x) => x.term));
    clauses = clauses.filter((key) => known.has(key) || !/^[a-z0-9ぁ-んァ-ヶー一-龯]+$/u.test(key));
    if (!clauses.length) return [];
  }
  // Use the same top-ten candidate pool at every requested limit so that
  // filtering an incidental first hit still allows a lower-ranked match.
  const pool = plan.question && plan.anchors.size >= 3 ? 10 : limit;
  const sql =
    "SELECT d.id,d.title,d.source,d.stamp,d.owner=? AS guide,d.body,-bm25(postings,3.0,1.0) AS score FROM postings JOIN docs d ON d.id=postings.rowid WHERE postings MATCH ? AND d.owner IN (?,?) ORDER BY score DESC,d.id LIMIT ?";
  const rows = await db
    .prepare(sql)
    .bind(guideOwner, match(clauses), owner, mine ? owner : guideOwner, pool)
    .all<Row>();
  const hits = [];
  for (const d of rows.results) {
    const { body, ...rest } = d;
    const { incidental, ...passage } = localPassage(body, normalize(d.title), plan);
    if (incidental) continue;
    hits.push({ ...rest, ...passage, kind: "local" });
    if (hits.length === limit) break;
  }
  return hits;
}
export async function wikipedia(q: string, limit: number, request: typeof fetch = fetch) {
  const domain = jp.test(q) ? "ja.wikipedia.org" : "en.wikipedia.org";
  const url = new URL("https://" + domain + "/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    list: "search",
    srsearch: q,
    srlimit: String(Math.min(5, limit)),
    srprop: "snippet",
    formatversion: "2",
  }).toString();
  const reply = await request(url, {
    signal: AbortSignal.timeout(4500),
    redirect: "error",
    headers: {
      "User-Agent": "LocalSearchMCP/0.0.0",
    },
  });
  if (!reply.ok) throw new Error("HTTP " + reply.status);
  const data = (await reply.json()) as {
    query?: { search?: { title: string; snippet: string; pageid: number }[] };
  };
  if (!Array.isArray(data.query?.search)) throw new Error("API error");
  return data.query.search
    .slice(0, limit)
    .filter((x) => Number.isSafeInteger(x.pageid))
    .map((x) => ({
      kind: "external",
      title: String(x.title).slice(0, 200),
      source: "https://" + domain + "/?curid=" + x.pageid,
      snippet: String(x.snippet ?? "")
        .replace(/<[^>]*>/g, "")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, "&")
        .slice(0, 250),
      stamp: new Date().toISOString(),
    }));
}
export async function search(
  db: D1Database,
  owner: string,
  args: Record<string, unknown>,
  allow: boolean,
  request: typeof fetch = fetch,
  track = true,
) {
  const t = Date.now(),
    q = field(args.query, "検索語", 180),
    terms = termList(q),
    limit = args.limit ?? 10;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 10)
    throw new Input("取得件数は1〜10件にしてください。");
  const requested = String(args.ranking ?? "auto");
  const mine = args.mine === true;
  // Use the same five-result decision window for every requested length.
  const auto = requested === "auto";
  const window = auto ? Math.max(limit, 5) : limit;
  const classic = () => local(db, owner, terms, window, mine, q);
  const literal = requested === "classic" || auto ? await classic() : null;
  // Protect the top three and any stronger evidence at ranks four and
  // five. At most two weak tail hits can move below the first five.
  let keep = Math.min(5, literal?.length ?? 0);
  while (literal && keep > 3 && literal[keep - 1].coverage < 0.25) keep--;
  const indexed =
    requested === "classic" ||
    (literal && (keep >= limit || (keep === 5 && literal.length >= limit)))
      ? null
      : await fieldSearch(
          db,
          owner,
          mine ? owner : guideOwner,
          terms,
          q,
          // Only non-leaders can be promoted. After window - keep distinct
          // non-leaders the fixed five and the requested prefix are both full.
          literal?.length ? window - keep : limit,
          requested,
          literal ? new Set(literal.slice(0, 5).map((x) => x.id)) : undefined,
        );
  const hits = literal ?? indexed ?? (await classic());
  if (literal && indexed) {
    // Only the leading five may influence promotion. A longer requested
    // list must not hide a translated match that also appears in its tail.
    const promoted = indexed.slice(0, 5 - keep);
    const position = Math.min(literal.length, 5 - promoted.length);
    const tail = literal.splice(position);
    literal.push(...promoted);
    const seen = new Set(literal.map((x) => x.id));
    for (const item of [...tail, ...indexed]) {
      if (!seen.has(item.id)) literal.push(item);
      seen.add(item.id);
    }
  }
  if (hits.length > limit) hits.length = limit;
  const sufficient = hits.some((h) => h.coverage >= 0.75);
  const external_requests = allow && !sufficient ? 1 : 0;
  let external: Awaited<ReturnType<typeof wikipedia>> = [],
    warning = "";
  if (external_requests) {
    try {
      external = await wikipedia(q, limit, request);
    } catch {
      warning = "Wikipedia から取得できませんでした。登録文書の結果を表示します。";
    }
  }
  const latency_ms = Date.now() - t;
  if (track)
    await db
      .prepare(
        "INSERT INTO usage(owner,requests,external,sufficient,failures) VALUES(?,1,?,?,?) ON CONFLICT(owner) DO UPDATE SET requests=requests+1,external=external+excluded.external,sufficient=sufficient+excluded.sufficient,failures=failures+excluded.failures",
      )
      .bind(owner, external_requests, Number(sufficient), Number(!!warning))
      .run();
  return {
    results: hits,
    ranking: indexed === null ? "classic" : requested,
    external,
    external_requests,
    sufficient,
    warning,
    latency_ms,
    mode: allow ? "hybrid" : "local_only",
  };
}
