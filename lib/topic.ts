// Separate looking up a language concept from a declaration that happens to
// share its name. Only operate on URLs actually returned by the search pool.
export function topicFit(query: string, url: URL, publisher: boolean) {
  if (!publisher) return 1;
  const text = query.normalize("NFKC").toLowerCase();
  const path = url.pathname.toLowerCase();
  const term = text.match(/\b(trait|enum|struct|macro|class|interface|module|function|namespace)(?:es|s)?\b/)?.[1];
  if (term && !/::|\b(std|api|reflection|metadata|typeinfo|introspection|runtime|derive)\b/.test(text)) {
    const decl = path.match(/\/(?:struct|enum|class|trait|fn|macro|interface)\.([a-z]+)\.html?$/);
    if (decl?.[1] === term && /\/(mem|reflect|type_info|metadata|reflection)\//.test(path)) return 0.61;
    if (/\/(guide|book|learn|tutorial|manual)\//.test(path) &&
      new RegExp("(?:^|[-_/])" + term + "(?:es|s)?(?:[./_-]|$)").test(path)) return 1.08;
  }
  if (/\b(methods?|operations?|usage|syntax|functions?)\b|メソッド|使い方/.test(text) &&
      !/performance|complexity|efficien|計算量|速度|性能/.test(text) &&
      /\/(?:performance|time-complexity|complexity|benchmarks?)(?:[./_-]|$)/.test(path)) return 0.76;
  return 1;
}
