// Opt-in metadata only. No URL generation, network access, or body excerpts.
export type RecordRow = {source: string; title: string; language: "ja" | "en"};
export function validateCatalog(input: unknown): RecordRow[] {
  if (!Array.isArray(input) || input.length > 2000) throw Error("Expected up to 2000 rows");
  const seen = new Set<string>();
  return input.map((row, index) => {
    const fail = () => { throw Error("Invalid or duplicate catalog entry " + (index + 1)); };
    if (!row || typeof row !== "object" ||
        Object.keys(row).sort().join() !== "language,source,title") return fail();
    const {source, title, language} = row;
    if (typeof source !== "string" || source.length > 600 ||
        !/^https:\/\/[a-z0-9.-]+\/[^?#\s\\]*$/.test(source) ||
        typeof title !== "string" || title.length > 160 || !title.trim() ||
        /[<>\p{C}]/u.test(title) || !["ja","en"].includes(language)) return fail();
    let url: URL;
    try { url = new URL(source); } catch { return fail(); }
    if (url.href !== source || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(url.hostname) ||
        /\.(?:local|localhost|internal|lan|test|invalid|onion|home|arpa)$/.test(url.hostname) ||
        seen.has(source)) return fail();
    seen.add(source);
    return {source, title: title.trim(), language};
  });
}
const norm = (text: string) => text.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
const terms = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];
export function rankCatalog(rows: RecordRow[], query: string) {
  const phrase = norm(query);
  const keys = [...new Set(terms(phrase))];
  if (!keys.length || keys.length > 32) return [];
  const exact = rows.flatMap(row => {
    const title = norm(row.title);
    const titleWords = new Set(terms(title));
    const urlWords = new Set(terms(norm(row.source.slice(8))));
    let score = 0;
    for (const key of keys) {
      if (titleWords.has(key) || (/[一-龥ぁ-ヿ]/.test(key) && title.includes(key))) score += 1;
      else if (urlWords.has(key)) score += 0.5;
      else return [];
    }
    const bonus = title === phrase ? 0.3 : title.includes(phrase) ? 0.15 : 0;
    return [{ ...row, project: new URL(row.source).hostname, weight: 0.7 * score / keys.length + bonus }];
  }).sort((a,b) => b.weight - a.weight || a.title.length - b.title.length ||
       (a.source < b.source ? -1 : a.source > b.source ? 1 : 0)).slice(0,10);
  // Preserve strict term matching for terse keyword queries. Only natural
  // navigation requests qualify for the second, partial-match pass.
  if (exact.length || !/(?:\b(?:where|find|show|what|please|website|site|portal)\b|[？?]|の|について|を|で)/u.test(phrase)) return exact;
  const segmenter = new Intl.Segmenter("ja", {granularity:"word"});
  const stop = new Set(("where is the official find show me a an can i what to of for in on please website site portal documentation reference " +
    "の を で に は が と も へ について 公式 サイト 情報 資料 文書 探 探す し て くだ さい 見 たい 調べ 調べる どこ").split(" "));
  const segmented = [...segmenter.segment(phrase)].filter(x => x.isWordLike).map(x => x.segment);
  const words = [...new Set(segmented.filter(x => !stop.has(x) && (x.length > 1 || /^[a-z0-9]$/u.test(x))))];
  if (!words.length || words.length > 32) return [];
  const indexed = rows.map(row => {
    const title = norm(row.title);
    const titleWords = new Set(terms(title));
    const urlWords = new Set(terms(norm(row.source.slice(8))));
    const match = (key: string) => titleWords.has(key) || (/[一-龥ぁ-ヿ]/.test(key) && title.includes(key)) ? 1 : urlWords.has(key) ? 0.5 : 0;
    return {row, match};
  });
  const rarity = words.map(key => 1 + Math.log((rows.length+1)/(1+indexed.filter(x=>x.match(key)>0).length)));
  const total = rarity.reduce((sum,v)=>sum+v,0);
  return indexed.flatMap(({row,match}) => {
    const hits = words.map(match);
    const count = hits.filter(Boolean).length;
    if (!count || count/words.length <= 0.5) return [];
    const score = hits.reduce<number>((sum,v,i)=>sum+v*rarity[i],0)/total;
    return [{...row,project:new URL(row.source).hostname,weight:0.65*score}];
  }).sort((a,b)=>b.weight-a.weight || a.title.length-b.title.length ||
    (a.source < b.source ? -1 : a.source > b.source ? 1 : 0)).slice(0,10);
}
