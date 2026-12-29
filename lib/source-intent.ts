// Promote URLs only when a returned result matches the requested identity.
// No generated links, answer lists, domain substring tests or hidden reference data.
export function repoIdentity(q: string) {
  if (!/\bgithub\b/i.test(q)) return;
  const name = q
    .toLowerCase()
    .replace(/\b(?:github|repository|repo|official)\b/g, " ")
    .trim();
  const match = name.match(
    /^([a-z0-9][a-z0-9-]{0,38})(\/|\s+)([a-z0-9][\w.-]{0,99})$/i,
  );
  if (!match || (match[2] !== "/" && !match[1].includes("-"))) return;
  return {
    owner: match[1],
    project: match[3],
    path: "/" + match[1] + "/" + match[3],
  };
}
export function sourceAffinity(
  q: string,
  source: string,
  jobs: ReadonlyArray<readonly [string, string]>,
  coverage: number,
) {
  const url = new URL(source),
    host = url.hostname.replace(/^www\./, ""),
    path = url.pathname.replace(/\/$/, "");
  for (const [engine, requested] of jobs) {
    if (
      (engine === "npm" &&
        host === "npmjs.com" &&
        path === "/package/" + requested) ||
      (engine === "crates" &&
        host === "crates.io" &&
        path.toLowerCase() === "/crates/" + requested.toLowerCase())
    )
      return 0.97;
  }
  const method = q
    .toLowerCase()
    .match(/\b([a-z][a-z0-9]*)\.prototype\.([a-z][a-z0-9]*)\b/);
  if (
    method &&
    path.toLowerCase().endsWith("/" + method[1] + "/" + method[2]) &&
    /\/(?:docs|reference|api)\//i.test(path)
  )
    return 0.82;
  const repo = repoIdentity(q);
  if (repo && host === "github.com" && path.toLowerCase() === repo.path)
    return 0.98;
  if (
    /\bwikipedia\b|ウィキペディア/i.test(q) &&
    /(^|\.)wikipedia\.org$/.test(host)
  ) {
    const lang = /[ぁ-ヿ一-龥]/.test(q) ? "ja" : "en";
    if (host !== lang + ".wikipedia.org") return 0;
    let article = "";
    try {
      article = decodeURIComponent(path.slice(6))
        .replace(/_/g, " ")
        .normalize("NFKC")
        .toLowerCase();
    } catch {
      return 0;
    }
    const topic = q
      .replace(/\bwikipedia\b|ウィキペディア/gi, " ")
      .trim()
      .normalize("NFKC")
      .toLowerCase();
    if (path.startsWith("/wiki/") && topic && article === topic) return 0.98;
    if (
      path.startsWith("/wiki/") &&
      topic &&
      article.replace(/[()]/g, "") === topic
    )
      return 0.97;
  }
  if (host === "developer.mozilla.org" && /\bmdn\b/i.test(q)) {
    const lang = /[ぁ-ヿ一-龥]/.test(q) ? "ja" : "en-US";
    const leaf = path.split("/").at(-1)?.toLowerCase();
    if (
      path.startsWith("/" + lang + "/docs/") &&
      path.includes("/Reference/") &&
      leaf &&
      q
        .toLowerCase()
        .split(/[\s.]+/)
        .includes(leaf)
    )
      return 0.97;
  }
  if (
    coverage < 0.18 ||
    !/\b(docs?|manual|tutorial|documentation|reference|api|book)\b|ドキュメント|使い方|リファレンス|入門/i.test(
      q,
    )
  )
    return 0;
  const names = (q.toLowerCase().match(/[a-z][a-z0-9-]{1,}/g) || []).filter(
    (name) =>
      !/^(developer|docs?|lang|api|manual|tutorial|reference|book|documentation|official|cloud|the|for|how|com|org|www|example|web|github|net|support|help|latest|code|blog|news)$/.test(
        name,
      ),
  );
  const labels = host.split(".");
  const stem = labels.at(-2)?.split("-") || [];
  if (!names.some((t) => stem.includes(t))) return 0;
  const doc =
    /^(docs?|developers?|reference|manual)\./.test(host) ||
    /\/(?:docs?|manual|book|api|reference|documentation|guide|tutorial)\//i.test(
      path,
    );
  if (
    !doc ||
    /(?:^|\/)(?:old|legacy|obsolete|draft|archive|deprecated)(?:\/|$)/i.test(
      path,
    )
  )
    return 0;
  return Math.min(0.6, 0.18 + 0.48 * coverage);
}
