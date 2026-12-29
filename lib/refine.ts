import { Input } from "./core";

type Constraints = {
  include: string[];
  exclude: string[];
  filetype: string;
  phrases: string[];
};
export function parseQuery(q: string) {
  const c: Constraints = {
    include: [],
    exclude: [],
    filetype: "",
    phrases: [],
  };
  if (q.includes("\u0001")) throw new Input("制御文字は使えません。");
  const masked = q.replace(/"([^"]*)"/g, (_, phrase) => {
    c.phrases.push(phrase.trim());
    return "\u0001" + (c.phrases.length - 1) + "\u0001";
  });
  if (masked.includes('"') || c.phrases.some((x) => !x))
    throw new Input("引用符は空でない語句を囲んでください。");
  let raw = masked
    .replace(/(^|\s)(-?)site:([^\s]*)/gi, (_, space, neg, value) => {
      let domain;
      try {
        domain = new URL("https://" + value).hostname.toLowerCase();
      } catch {
        throw new Input("site: にドメインを指定してください。");
      }
      if (
        !domain.includes(".") ||
        !value ||
        /[\\\/:@?#%\[\]]/.test(value) ||
        !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain) ||
        c.include.length + c.exclude.length >= 5
      )
        throw new Input("site: は有効なドメイン5件までです。");
      (neg ? c.exclude : c.include).push(domain);
      return space;
    })
    .replace(/(^|\s)filetype:([^\s]*)/gi, (_, space, type) => {
      if (!/^[a-z0-9]{1,10}$/i.test(type) || c.filetype)
        throw new Input("filetype: には拡張子を1件指定してください。");
      c.filetype = type.toLowerCase();
      return space;
    })
    .replace(/\u0001(\d+)\u0001/g, (_, i) => c.phrases[Number(i)]);
  raw = raw.trim().replace(/\s+/g, " ");
  if (!raw) throw new Input("絞り込みのほかに検索語が必要です。");
  return { text: raw, filters: c };
}
const normalized = (s: string) =>
  s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
export function included(
  x: { source: string; title: string; snippet: string },
  c: Constraints,
) {
  const u = new URL(x.source),
    host = u.hostname;
  const matches = (d: string) => host === d || host.endsWith("." + d);
  if ((c.include.length && !c.include.some(matches)) || c.exclude.some(matches))
    return false;
  if (c.filetype && !u.pathname.toLowerCase().endsWith("." + c.filetype))
    return false;
  return c.phrases.every(
    (t) =>
      normalized(x.title).includes(normalized(t)) ||
      normalized(x.snippet).includes(normalized(t)),
  );
}
// Extract a likely organisation name. An uncertain lookup is ignored. Never
// synthesize a URL from a guessed domain or turn a directory into a search hit.
export function namedSubject(q: string) {
  const text = q
    .trim()
    .replace(/^(?:公式|the |latest |current |news |official )/i, "");
  const ja = text.match(
    /^[\p{Script=Han}\p{Script=Katakana}ぁ-ゖー・A-Za-z]{2,23}(?:研究所|博物館|美術館|動物園|科学館|銀行|大学|図書館|政府|財団|協会|学会|連合|機構|委員会|天文台|センター|省|庁|局|公社|株式会社)(?=\s|の|$)/u,
  );
  if (ja) return ja[0];
  const jp = text.split(/\s/)[0];
  if (
    /^[\p{Script=Han}\p{Script=Katakana}ー]{3,18}$/u.test(jp) &&
    /(?:製品|ニュース|発表|リリース|公式|会社|本社)/.test(text)
  )
    return jp;
  const phrase = text.match(
    /^(?:[A-Z][a-zA-Z-]+(?:\s+(?:of|for|the|and))?\s+){1,4}[A-Z][a-zA-Z-]+(?=\s|$)/,
  )?.[0];
  if (phrase) return phrase;
  const acronym = text.match(/^[A-Z]{3,9}\b/)?.[0];
  return acronym || "";
}
export function entityId(json: any, name: string) {
  if (!Array.isArray(json?.search)) throw new Error("unexpected_response");
  const valid = json.search.filter(
    (x: any) =>
      /^Q[1-9][0-9]*$/.test(x.id) &&
      [x.label, x.match?.text].some(
        (s) => typeof s === "string" && normalized(s) === normalized(name),
      ),
  );
  if (valid.length !== 1) return null;
  const item = valid[0];
  return {
    id: item.id as string,
    label: String(item.label || name).slice(0, 130),
  };
}
export function siteRecords(json: any, item: { id: string; label: string }) {
  const claims = json?.claims?.P856;
  if (!Array.isArray(claims)) return [];
  return claims
    .filter(
      (v: any) =>
        v.rank !== "deprecated" &&
        !v.qualifiers?.P582 &&
        typeof v.mainsnak?.datavalue?.value === "string",
    )
    .map((v: any) => v.mainsnak.datavalue.value as string)
    .filter((s: string) => /^https:\/\/[^?#\s]+$/i.test(s))
    .slice(0, 4)
    .map((url: string) => ({
      url,
      title: item.label + " ・ ウェブサイト候補",
      snippet: "Wikidata P856 登録先。現在の運営主体と内容は要確認。",
      reference_record: "https://www.wikidata.org/wiki/" + item.id,
    }));
}

// Prefer a precise foreign topic for a Japanese name followed by an acronym.
// Keep explicit language requests.
export function foreignTopic(q: string) {
  if (!/[\u3000-\u9fff]/.test(q) || /日本語|和訳|日本国内|日本の/.test(q))
    return "";
  const words = q
    .split(/\s+/)
    .filter((x) => /^[A-Za-z][a-zA-Z0-9_-]*$/.test(x));
  if (
    words.length < 3 ||
    !/^[A-Z]{2,9}$/.test(words[0]) ||
    !words.slice(1).some((w) => /^[a-z]{3}/.test(w))
  )
    return "";
  const currency = /\b(?:rates?|currency|exchange)\b/i.test(q)
    ? q
        .split(/\s+/)
        .map(
          (x) =>
            (
              ({
                円: "JPY",
                日本円: "JPY",
                ドル: "USD",
                米ドル: "USD",
                ユーロ: "EUR",
                英ポンド: "GBP",
              }) as Record<string, string>
            )[x],
        )
        .filter(Boolean)
    : [];
  return [...words, ...currency].join(" ");
}
export function directoryMatch(source: string, urls: URL[]) {
  const candidate = new URL(source),
    host = candidate.hostname.replace(/^www\./, "");
  return urls.some((u) => {
    const target = u.hostname.replace(/^www\./, "");
    if (host !== target && !host.endsWith("." + target)) return false;
    const path = u.pathname
      .replace(/^\/[a-z]{2}(-[a-z]{2})?\/?$/i, "")
      .replace(/\/(?:index\.(?:html?|php))?$/i, "");
    return (
      !path ||
      // Two localized records must share a full terminal branch.
      (path.split("/").length >= 3 &&
        (() => {
          const branch = path.split("/").at(-1)!;
          return (
            branch.length >= 4 &&
            !/^(home|news|index|page|main|about|info|contact|events|english|japanese)$/i.test(
              branch,
            ) &&
            candidate.pathname.split("/")[1] === branch &&
            urls.some(
              (v) =>
                v.hostname === u.hostname &&
                v.pathname.replace(/\/$/, "") !== path &&
                v.pathname.replace(/\/$/, "").endsWith("/" + branch),
            )
          );
        })()) ||
      candidate.pathname === path ||
      candidate.pathname.startsWith(path + "/")
    );
  });
}
