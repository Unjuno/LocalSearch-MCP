// Query a group of short introductory extracts in the same MediaWiki search
// response. No follow-up request. Never treat a search snippet as the extract.
export function mediaParams(q: string) {
  return new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: q.replace(/\bwikipedia\b|ウィキペディア/gi, " ").trim() || q,
    gsrlimit: "6",
    gsrnamespace: "0",
    prop: "extracts",
    exintro: "1",
    explaintext: "1",
    exchars: "1200",
    exlimit: "6",
    formatversion: "2",
    maxlag: "5",
  });
}
export function mediaRows(data: any, host: string) {
  if (!/^(ja|en)\.wikipedia\.org$/.test(host))
    throw new Error("unexpected_response");
  if (data?.error)
    throw new Error(
      data.error.code === "maxlag" ? "service_lag" : "unexpected_response",
    );
  const pages = data?.query?.pages;
  const rows = Array.isArray(pages) ? pages : (data?.query?.search ?? []);
  if (!Array.isArray(rows)) throw new Error("unexpected_response");
  return rows
    .filter(
      (x) =>
        x &&
        !x.missing &&
        (x.ns === undefined || x.ns === 0) &&
        typeof x.title === "string" &&
        x.title.trim(),
    )
    .sort((a, b) => (a.index ?? 100) - (b.index ?? 100))
    .map((x) => {
      const text =
        Array.isArray(pages) && typeof x.extract === "string"
          ? x.extract
              .trim()
              .slice(0, 1350)
              .replace(/[\ud800-\udbff]$/, "")
          : "";
      return {
        url:
          "https://" +
          host +
          "/wiki/" +
          encodeURIComponent(x.title.replace(/ /g, "_")).replace(/%2F/gi, "/"),
        title: x.title,
        snippet: text || x.snippet,
        lead: text,
      };
    });
}
