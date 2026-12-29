import { arxivQuery, arxivId } from "./paper";
import { repoIdentity } from "./source-intent";
import { planQuery } from "./intelligence";
import { namedSubject, foreignTopic } from "./refine";
import { Input } from "./core";
function spec(
  label: string,
  link: string,
  scope: string,
  interval: number,
  license = "Original rights apply",
) {
  return { label, link, scope, interval, monthly: 900, license };
}
export const extraEngines = {
  freeserp: spec(
    "FreeSerp Global",
    "https://freeserp.ai/docs.php",
    "general",
    2400,
  ),
  purili: spec(
    "Purili",
    "https://puri.li/",
    "general",
    11000,
    "Personal, non-commercial only",
  ),
  wikidata: spec(
    "Wikidata",
    "https://www.wikidata.org/",
    "directory",
    4000,
    "Wikidata CC0 metadata, verify linked site",
  ),
  openalex: spec(
    "OpenAlex",
    "https://openalex.org/",
    "academic",
    2500,
    "OpenAlex metadata CC0, no paid key",
  ),
  datacite: spec(
    "DataCite",
    "https://commons.datacite.org/",
    "academic",
    3000,
    "DataCite metadata CC0",
  ),
  github: spec("GitHub", "https://docs.github.com/rest/search", "code", 7500),
  npm: spec(
    "npm Public Registry",
    "https://api-docs.npmjs.com/",
    "code",
    3000,
    "npm Public Registry API metadata, original package rights apply",
  ),
  crates: spec(
    "crates.io",
    "https://crates.io/data-access",
    "code",
    3000,
    "crates.io API metadata, original crate rights apply",
  ),
  qiita: spec(
    "Qiita",
    "https://qiita.com/api/v2/docs",
    "code",
    61000,
    "Qiita API, no scraping",
  ),
  epmc: spec(
    "Europe PMC",
    "https://europepmc.org/RestfulWebService",
    "academic",
    1700,
  ),
  ndl: spec(
    "国立国会図書館サーチ",
    "https://ndlsearch.ndl.go.jp/",
    "catalog",
    7000,
    "国立国会図書館サーチ提供、各機関の条件に準拠",
  ),
  egov: spec(
    "e-Gov データポータル",
    "https://data.e-gov.go.jp/data/api_guide",
    "official",
    5500,
    "e-Gov 出典明記、各データの利用条件に準拠",
  ),
  hn: spec("Hacker News", "https://hn.algolia.com/api", "news", 3000),
  gdelt: spec("GDELT", "https://www.gdeltproject.org/", "news", 11000),
  rfc: spec(
    "RFC Editor metadata",
    "https://www.rfc-editor.org/series/rfc-download/",
    "official",
    3000,
  ),
  arxiv: spec(
    "arXiv",
    "https://info.arxiv.org/help/api/index.html",
    "academic",
    6000,
    "arXiv metadata; original rights apply",
  ),
};
export function validatePublicQuery(q: string) {
  if (
    /[\u0000-\u001f]|(?:[a-z0-9._%+-]+@[\w.-]+\.[a-z]{2,})|(?:\b(?:sk-|gh[pousr]_|github_pat_|AKIA|eyJ)[\w.-]{12,})|(?:password|api[-_ ]?key|secret|token|パスワード)\s*[=:：]\s*\S+|bearer\s+\S+|-----BEGIN [A-Z ]+KEY-----|https?:\/\/[^ \t/?#]*@/i.test(
      q.normalize("NFKC"),
    )
  )
    throw new Input(
      "メールアドレスや認証情報の疑いがあるため送信を中止しました。機密情報を除いてください。",
    );
}
type NewEngine = keyof typeof extraEngines;
type AnyEngine =
  | "navigation"
  | "inventory"
  | NewEngine
  | "mwmbl"
  | "wiby"
  | "marginalia"
  | "wikipedia"
  | "crossref";
// Keep operators verbatim. In a question, send an additional provider
// a few content words, leaving the raw query on the primary route.
export function focusedQuery(q: string) {
  if (/["「」]|:\/|\b(?:site|filetype|intitle):/i.test(q)) return q;
  const terms = q
    .split(/\s+/)
    .filter(
      (x) =>
        x &&
        !/^(?:compare|is|what|does|are|and|with|how|define|in|of|on|for|by|where|the|to|or|a|an|can|which|provide|please|explain|report|research|paper|文献|論文|について|違い|の集計方法の違い)$/i.test(
          x,
        ),
    );
  const key = terms.filter((x) => /^[A-Z0-9-]{2,}$/.test(x));
  return (
    terms
      .filter((x, i) => i < 3 || key.includes(x))
      .join(" ")
      .replace(/[?？]$/, "")
      .trim() || q
  ).slice(0, 180);
}
export function subjectQuery(q: string) {
  if (/["「」]|:\/|\b(?:site|filetype|intitle):/i.test(q)) return q;
  const clean = q
    .replace(
      /(?:を教えて|を調べて|について|に関する|のページ|を知りたい|を探して)[。？]?$/u,
      "",
    )
    .trim();
  const parts = clean
    .split(/\s+/)
    .filter(
      (t) =>
        !/^(?:official|page|website|home|homepage|recent|current|latest|news|documentation|example|examples|reference|manual|release|releases|press|the|a|an|how|are|is|for|and|what|does|with|of|to|in|by|最新|公式|公式サイト|ドキュメント|日本語版|使い方|利用方法|ページ|資料|文献|論文|一覧|事例|方法|解説|ニュース|プレスリリース)$/i.test(
          t,
        ),
    );
  return (
    parts
      .join(" ")
      .replace(/[。?？]$/, "")
      .trim() ||
    clean ||
    q
  );
}
export function scholarlyQuery(q: string) {
  const quoted = q.match(/["「]([^"」]{5,})["」]/);
  if (quoted) return quoted[1];
  return (
    q
      .replace(
        /(?:\b(?:original paper|research paper|preprint|journal article|arxiv|pubmed|pdf|et al)\b|原著論文|文献|論文|全文|の論文)/gi,
        " ",
      )
      .replace(/\s+/g, " ")
      .trim() || q
  );
}
const packageNames = {
  npm: /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i,
  crates: /^[a-z][a-z0-9_-]{0,63}$/i,
};

// Only send a single package identifier to a registry named by the user.
// Leave ambiguous prose, comparisons and CLI help to the general providers.
function registryQuery(q: string): ["npm" | "crates", string] | undefined {
  const words = q
    .normalize("NFKC")
    .replace(/[?。]$/, "")
    .replace(
      /(?:パッケージ|クレート|ライブラリ|レジストリ|最新版?|バージョン|公式|使い方|の|を教えて|「|」|")/g,
      " ",
    )
    .trim()
    .split(/\s+/);
  const has = (pattern: RegExp) => words.some((w) => pattern.test(w));
  const npm = has(/^(?:npm|npmjs\.com)$/i);
  const crates =
    has(/^crates\.io$/i) ||
    (has(/^rust$/i) && (has(/^crates?$/i) || /クレート/.test(q))) ||
    /^cargo\s+(?:search|add|info)\s/i.test(q);
  if (npm === crates) return;
  const engine = npm ? "npm" : "crates";
  const marker = npm
    ? /^(?:npm|npmjs\.com|install|i|view|show)$/i
    : /^(?:crates\.io|rust|crates?|cargo|add|info)$/i;
  const labels =
    /^(?:on|in|of|for|the|find|what|is|latest|current|version|official|package|registry|docs|documentation|license|search)$/i;
  const names = words.filter((w) => !marker.test(w) && !labels.test(w));
  if (
    crates &&
    names.length === 2 &&
    words[0] === names[0] &&
    /^rust$/i.test(words[1]) &&
    /^crate$/i.test(words[2]) &&
    !/^(?:vs|or|and|versus|compare|alternatives?)$/i.test(names[1])
  )
    names.pop();
  if (
    names.length !== 1 ||
    !packageNames[engine].test(names[0]) ||
    /^(?:help|login|publish|uninstall|audit|init|cache|config|update|outdated|run|ci|list|packages|error|cli|commands?|tutorial|news|api)$/i.test(
      names[0],
    )
  )
    return;
  return [engine, names[0]];
}

export function routes(
  q: string,
  category: string,
  mode: string,
  key: boolean,
) {
  const repo = repoIdentity(q);
  const exactRepo = repo && repo.project + " in:name user:" + repo.owner;
  const plan = planQuery(q),
    ja = plan.japanese,
    registry =
      category === "web" || category === "code" ? registryQuery(q) : undefined,
    intent = registry ? "code" : category === "web" ? plan.intent : category;
  const en = plan.expanded.slice(0, 180).trim() || q;
  const native = plan.native || q;
  const rawSubject = subjectQuery(native);
  const broad = subjectQuery(en);
  const paper = scholarlyQuery(ja && /[\u3040-\u9fff]/.test(en) ? q : en);
  const mixed = rawSubject
    .split(/\s+/)
    .filter((w) => /^[A-Za-z][A-Za-z0-9.+#_-]*$/.test(w));
  const alternate = ja && mixed.length >= 2 ? mixed.join(" ") : broad;
  const jobs = new Map<AnyEngine, string>();
  const add = (e: AnyEngine, v: string = q) => {
    if (v && !jobs.has(e)) jobs.set(e, v.slice(0, 180));
  };
  const tech =
    /量子化|llm|機械学習|人工知能|推論|言語モデル|プログラム|実装|python|[a-z]script|rust\b|api\b|gpu\b/i.test(
      q,
    );
  const terms =
    native
      .replace(
        /(?:日本語[での]?\s+|について|を調べて|を教えて|最新の|の違い)/g,
        " ",
      )
      .trim() || q;
  const compact =
    terms.match(
      /国勢調査|人口推計|人口動態|消費者物価指数|気象観測|労働力調査|統計年鑑|地震|台風|防災|気候変動|再生可能エネルギー|交通事故/,
    )?.[0] ||
    terms.split(/[ 、。のと]/)[0] ||
    q;
  const foreign = intent === "code" ? "" : foreignTopic(q);
  add("freeserp", foreign || (intent === "academic" ? scholarlyQuery(q) : q));
  // Keep a Japanese term route even when a complete translation is available.
  // Prefer English on Mwmbl only for a fully translated technical query.
  const second = ja && intent === "official" ? native : alternate;
  add("mwmbl", second.length > 68 ? focusedQuery(second) : second);
  if (mode === "fast" && category !== "web")
    add(
      category === "code"
        ? "github"
        : category === "academic"
          ? "crossref"
          : category === "news"
            ? "hn"
            : "egov",
      category === "official"
        ? compact
        : category === "code" && exactRepo
          ? exactRepo
          : en,
    );
  if (mode !== "fast") {
    const rfc = q.match(/\brfc[\s_-]*([1-9]\d{0,4})\b/i);
    if (rfc) add("rfc", rfc[1]);
    const entity = namedSubject(q);
    if (/\bwikipedia\b|ウィキペディア/i.test(q)) add("wikipedia", q);
    if (entity && intent !== "code") add("wikidata", entity);
    if (intent === "academic" || arxivId(q) || /\barxiv\b/i.test(q)) {
      add("arxiv", /\barxiv\b/i.test(q) || arxivId(q) ? q : en);
      add("openalex", paper);
      add("datacite", paper);
      if (
        /biolog|medical|pubmed|clinic|disease|医学|医療|治療|がん|疾患|生物/i.test(
          q,
        )
      )
        add("epmc", paper);
      if (mode !== "balanced") add("crossref", paper);
    }
    if (repo || /\bgithub\b/i.test(q) || ((intent === "code" || tech) &&
        (mode !== "balanced" || !/documentation|manual|reference|ドキュメント|入門|公式|リファレンス/i.test(q)))) {
      if (ja) add("qiita", terms);
      add(
        "github",
        exactRepo ||
          focusedQuery(
            alternate.replace(/\bgithub\b/gi, " ").trim() || alternate,
          ),
      );
    }
    if (intent === "news" || plan.freshness) {
      add("gdelt", focusedQuery(alternate));
      add("hn", focusedQuery(alternate));
    }
    if (ja && (intent === "official" || /調査|観測|人口|予算/.test(q)))
      add(
        "egov",
        terms
          .split(/\s+/)
          .find((w) =>
            /(調査|統計|推計|白書|予算|データ|観測|動態|年報|年鑑)$/.test(w),
          ) || compact,
      );
    if (ja && !tech && intent !== "news" && mode !== "balanced")
      add("ndl", terms);
    if (key) add("marginalia", en);
    if (
      mode !== "balanced" ||
      foreign ||
      (!ja && alternate.split(/\s+/).length >= 3)
    )
      add("purili", ja && !foreign ? native : focusedQuery(alternate));
    add("wiby", focusedQuery(alternate));
    if (mode !== "balanced" && tech) add("arxiv", en);
    add("wikipedia", foreign ? q : rawSubject);
  }
  const limit = mode === "fast" ? 3 : mode === "balanced" ? 7 : 9;
  const selected = [...jobs.entries()].slice(0, limit);
  if (registry) {
    // If at capacity, replace an auxiliary source, preserving general search.
    if (selected.length === limit) {
      const index = selected.findLastIndex(
        ([e]) =>
          !["freeserp", "mwmbl", "wiby", "marginalia", "purili"].includes(e),
      );
      if (index >= 0) selected.splice(index, 1);
    }
    if (selected.length < limit) selected.splice(2, 0, registry);
  }
  return { plan: { ...plan, intent }, jobs: selected };
}
export function extraUrl(e: NewEngine, q: string) {
  const make = (base: string, params: Record<string, string>) => {
    const u = new URL(base);
    u.search = new URLSearchParams(params).toString();
    return u;
  };
  switch (e) {
    case "wikidata":
      return make("https://www.wikidata.org/w/api.php", {
        format: "json",
        action: "wbsearchentities",
        language: /[\u3000-\u9fff]/.test(q) ? "ja" : "en",
        search: q,
        limit: "4",
        type: "item",
        maxlag: "5",
      });
    case "openalex":
      return make("https://api.openalex.org/works", {
        search: q,
        per_page: "8",
        select: "id,title,doi,primary_location,publication_date,authorships",
      });
    case "datacite":
      return make("https://api.datacite.org/dois", {
        query: q,
        "page[size]": "6",
        "fields[dois]": "titles,url,publisher,publicationYear",
      });
    case "freeserp":
      return make("https://freeserp.ai/api.php", {
        index: "web",
        q,
        size: "20",
        ...(planQuery(q).freshness ? { fresh: "1" } : {}),
        ...(/[\u3000-\u9fff]/u.test(q) ? { lang: "ja" } : {}),
      });
    case "purili":
      return make("https://puri.li/api/search", { q, page: "1", exact: "1" });
    case "npm":
      return make("https://registry.npmjs.org/-/v1/search", {
        text: q,
        size: "5",
      });
    case "crates":
      return make("https://crates.io/api/v1/crates", { q, per_page: "5" });
    case "qiita":
      return make("https://qiita.com/api/v2/items", {
        query: q,
        per_page: "3",
        page: "1",
      });
    case "github": {
      // Preserve the route's existing query representation and cache key.
      const exact = q.match(
        /^([a-z0-9][\w.-]{0,99}) in:name user:([a-z0-9][a-z0-9-]{0,38})$/i,
      );
      if (exact)
        return new URL(
          "https://api.github.com/repos/" + exact[2] + "/" + exact[1],
        );
      return make("https://api.github.com/search/repositories", {
        q,
        per_page: "6",
      });
    }
    case "epmc":
      return make("https://www.ebi.ac.uk/europepmc/webservices/rest/search", {
        query: q,
        pageSize: "6",
        format: "json",
      });
    case "ndl":
      return make("https://ndlsearch.ndl.go.jp/api/opensearch", {
        any: q,
        cnt: "5",
      });
    case "egov":
      return make("https://data.e-gov.go.jp/data/api/action/package_search", {
        q,
        rows: "4",
      });
    case "hn":
      return make("https://hn.algolia.com/api/v1/search_by_date", {
        query: q.replace(/\b(latest|news|recent)\b/gi, "").trim() || q,
        tags: "story",
        hitsPerPage: "8",
      });
    case "gdelt":
      return make("https://api.gdeltproject.org/api/v2/doc/doc", {
        query: q.replace(/\b(latest|news|recent)\b/gi, "").trim() || q,
        mode: "artlist",
        format: "json",
        timespan: "30d",
        maxrecords: "8",
        sort: "datedesc",
      });
    case "rfc":
      if (!/^[1-9]\d{0,4}$/.test(q))
        throw new Input("RFC番号を確認してください");
      return new URL("https://www.rfc-editor.org/rfc/rfc" + q + ".json");
    case "arxiv":
      return make("https://export.arxiv.org/api/query", {
        ...(arxivId(q)
          ? { id_list: arxivId(q)! }
          : { search_query: arxivQuery(q) }),
        start: "0",
        max_results: "16",
      });
  }
}
function xml(s: string, key: string) {
  return (
    s.match(
      new RegExp("<" + key + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + key + ">", "i"),
    )?.[1] || ""
  )
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .trim();
}
export function parseExtra(e: NewEngine, body: string) {
  if (e === "ndl" || e === "arxiv") {
    if (!/<(?:rss|feed)[\s>]/i.test(body))
      throw new Error("unexpected_response");
    return (
      body.match(
        e === "ndl"
          ? /<item\b[^>]*>[\s\S]*?<\/item>/gi
          : /<entry\b[^>]*>[\s\S]*?<\/entry>/gi,
      ) || []
    ).map((v) =>
      e === "ndl"
        ? {
            url: xml(v, "link"),
            title: xml(v, "title"),
            snippet: [
              xml(v, "dc:creator"),
              xml(v, "dc:publisher"),
              xml(v, "dc:date"),
            ]
              .filter(Boolean)
              .join(" · "),
          }
        : {
            url: xml(v, "id").replace(
              /^http:\/\/arxiv.org\//,
              "https://arxiv.org/",
            ),
            title: xml(v, "title"),
            snippet: xml(v, "summary"),
            published_at: xml(v, "published"),
          },
    );
  }
  const d = JSON.parse(body);
  switch (e) {
    case "wikidata":
      return [];
    case "openalex":
      return d.results?.map((x: any) => ({
        title: x.title,
        url: x.primary_location?.landing_page_url || x.doi || x.id,
        published_at: x.publication_date,
        snippet: [
          x.authorships
            ?.slice(0, 5)
            .map((a: any) => a.author?.display_name)
            .filter(Boolean)
            .join(", "),
          x.primary_location?.source?.display_name,
          x.doi,
        ]
          .filter(Boolean)
          .join(" · "),
      }));
    case "datacite":
      return d.data?.map(({ id, attributes: a }: any) => ({
        title: a.titles?.[0]?.title,
        url: a.url || "https://doi.org/" + id,
        snippet: [a.publisher, a.publicationYear, id]
          .filter(Boolean)
          .join(" · "),
      }));
    case "rfc": {
      if (
        !/^RFC[1-9]\d{0,4}$/.test(d?.doc_id) ||
        !Array.isArray(d.format) ||
        !d.title
      )
        throw new Error("unexpected_response");
      const stem = "https://www.rfc-editor.org/rfc/" + d.doc_id.toLowerCase();
      return [
        {
          url: stem + (d.format.includes("HTML") ? ".html" : ".txt"),
          title: d.doc_id + " " + d.title,
          snippet: d.abstract || "",
        },
      ];
    }
    case "freeserp":
      if (d.ok !== true || d.index !== "web" || d.engine_fallback)
        throw new Error("no_web_index");
      return d.results;
    case "purili":
      return d.results;
    case "npm":
    case "crates": {
      const entries = e === "npm" ? d?.objects : d?.crates;
      if (!Array.isArray(entries)) throw new Error("unexpected_response");
      return entries.slice(0, 5).flatMap((row) => {
        const item = e === "npm" ? row?.package : row;
        const name = item?.name;
        if (typeof name !== "string" || !packageNames[e].test(name)) return [];
        const url =
          e === "npm"
            ? item.links?.npm
            : "https://crates.io/crates/" + encodeURIComponent(name);
        if (e === "npm" && url !== "https://www.npmjs.com/package/" + name)
          return [];
        const version = e === "npm" ? item.version : item.max_version;
        return [
          {
            url,
            title: name + (e === "npm" ? " – npm" : " – crates.io"),
            snippet: [typeof version === "string" && version, item.description]
              .filter((value) => typeof value === "string" && value)
              .join(" · "),
            ...(e === "npm" ? { published_at: item.date } : {}),
          },
        ];
      });
    }
    case "qiita":
      return d
        .filter((x: any) => !x.private)
        .map((x: any) => ({
          url: x.url,
          title: x.title,
          snippet:
            "@" +
            x.user.id +
            " · " +
            x.tags.map((y: any) => y.name).join(" / "),
          published_at: x.created_at,
        }));
    case "github": {
      const entries = Array.isArray(d?.items) ? d.items : [d];
      if (
        !Array.isArray(d?.items) &&
        (typeof d?.full_name !== "string" ||
          !/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9][\w.-]{0,99}$/i.test(
            d.full_name,
          ) ||
          d.html_url !== "https://github.com/" + d.full_name ||
          d.private === true)
      )
        throw new Error("unexpected_response");
      return entries.map((x: any) => ({
        url: x.html_url,
        title: x.full_name,
        snippet: x.description,
        published_at: x.created_at,
      }));
    }
    case "egov":
      return d.result?.results?.flatMap((x: any) => {
        const dataset =
          "https://data.e-gov.go.jp/data/dataset/" + encodeURIComponent(x.name);
        const credit = x.organization?.title || "e-Gov";
        const resources = (Array.isArray(x.resources) ? x.resources : [])
          .filter(
            (r: any) =>
              typeof r?.url === "string" &&
              /^https:\/\/[^/?#]+\.go\.jp\//i.test(r.url) &&
              r.name,
          )
          .slice(0, 3);
        return [
          {
            url: dataset,
            title: x.title,
            snippet: [credit, x.notes].filter(Boolean).join(" · "),
          },
          ...resources.map((r: any) => ({
            url: r.url,
            title: r.name,
            snippet: [credit, x.title, r.format].filter(Boolean).join(" · "),
            reference_record: dataset,
          })),
        ];
      });
    case "hn":
      return d.hits?.map((x: any) => ({
        url: x.url || "https://news.ycombinator.com/item?id=" + x.objectID,
        title: x.title,
        snippet: "Hacker News · " + x.author + " · " + x.created_at,
      }));
    case "gdelt":
      return (d.articles || []).map((x: any) => ({
        url: x.url,
        title: x.title,
        snippet: x.domain + " · GDELT 収録 " + x.seendate,
      }));
    case "epmc":
      return d.resultList?.result?.map((x: any) => ({
        url:
          "https://europepmc.org/article/" +
          encodeURIComponent(x.source) +
          "/" +
          encodeURIComponent(x.id),
        title: x.title,
        snippet: [x.journalTitle, x.authorString].filter(Boolean).join(" · "),
        published_at: x.firstPublicationDate,
      }));
  }
}
