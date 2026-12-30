// No network calls or personal search history. The optional neural score uses
// only the local glossary. Scores are relative to one candidate pool.
import { compactJapanese, usableTranslation } from "./japanese";
import { namedSubject, foreignTopic } from "./refine";
import { embedAliases, embeddingCosine } from "./neural";
export type SearchPlan = {
  intent: "web" | "academic" | "code" | "news" | "official";
  japanese: boolean;
  native?: string;
  expanded: string;
  concepts: string[];
  freshness: boolean;
};

const japanese = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const normalize = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();

// Canonical English label first. Aliases represent concepts for scoring only.
// Longest matches take priority so e.g. 量子化 does not become 量子 + 化.
const thesaurus = [
  ["Japanese", "日本語"], ["English", "英語"], ["Japan", "日本"],
  ["Tokyo", "東京", "東京都"], ["Kyoto", "京都", "京都市"], ["Osaka", "大阪"],
  ["Mount Fuji", "富士山"], ["height", "標高", "高さ", "elevation"],
  ["Japan Meteorological Agency", "気象庁"], ["weather", "天気", "気象"], ["forecast", "予報"], ["temperature", "気温"],
  ["earthquake", "地震"], ["tsunami", "津波"], ["typhoon", "台風"],
  ["disaster prevention", "防災"], ["climate change", "気候変動"],
  ["renewable energy", "再生可能エネルギー", "再エネ"], ["solar power", "太陽光発電"],
  ["electricity", "電力"], ["battery", "電池", "蓄電池", "batteries"],
  ["population", "人口"], ["population census", "国勢調査"], ["statistics", "統計", "統計データ"],
  ["government", "政府"], ["open data", "オープンデータ"], ["official", "公式"],
  ["public transport", "公共交通"], ["railway", "鉄道"], ["train schedule", "時刻表"],
  ["tourism", "観光"], ["history", "歴史"], ["culture", "文化"], ["education", "教育"],
  ["economy", "経済"], ["inflation", "物価上昇", "インフレ"], ["consumer price index", "消費者物価指数", "cpi"],
  ["law", "法律", "法令"], ["policy", "政策"], ["space", "宇宙"],
  ["quantum computing", "量子コンピュータ", "量子計算", "量子コンピューター"],
  ["quantization", "量子化", "quantisation", "quantized", "quantised"],
  ["inference", "推論"], ["acceleration", "高速化", "speedup"],
  ["LLM", "大規模言語モデル", "large language model", "large language models", "llms"],
  ["AI", "人工知能", "artificial intelligence"], ["generative AI", "生成AI"],
  ["machine learning", "機械学習"], ["deep learning", "深層学習"],
  ["natural language processing", "自然言語処理", "nlp"], ["neural network", "ニューラルネットワーク", "neural networks"],
  ["training", "訓練", "学習"], ["accuracy", "精度"], ["performance", "性能"],
  ["compression", "圧縮"], ["latency", "遅延", "レイテンシ"], ["speed", "速度"],
  ["optimization", "最適化", "optimisation"], ["parallel processing", "並列処理"],
  ["multilingual", "多言語"], ["translation", "翻訳"], ["image generation", "画像生成"],
  ["image recognition", "画像認識"], ["speech recognition", "音声認識"],
  ["web search", "ウェブ検索", "web検索"], ["information retrieval", "情報検索"],
  ["search engine", "検索エンジン", "search engines"], ["semantic search", "意味検索"],
  ["full text search", "全文検索", "full-text search"], ["vector search", "ベクトル検索"],
  ["embedding", "埋め込み", "embeddings"], ["search", "検索"], ["database", "データベース"],
  ["programming", "プログラミング"], ["source code", "ソースコード"],
  ["implementation", "実装"], ["runtime", "ランタイム", "実行環境"],
  ["benchmark", "ベンチマーク", "benchmarks"], ["example", "例", "使用例", "examples"],
  ["release", "リリース"], ["documentation", "ドキュメント", "仕様書", "docs"],
  ["specification", "仕様"], ["library", "ライブラリ"], ["error", "エラー"],
  ["tutorial", "入門", "使い方"], ["data", "データ"], ["model", "モデル", "models"],
  ["comparison", "比較"], ["experimental", "実験"], ["review", "レビュー"], ["paper", "論文", "学術論文", "論文集", "papers"], ["study", "研究", "studies"],
  ["systematic review", "系統的レビュー"], ["results", "結果"],
  ["latest version", "最新版"], ["latest", "最新", "最近", "recent"], ["today", "本日", "今日"], ["news", "ニュース", "速報"],
];
const labels = new Map<string, string>();
for (const group of thesaurus)
  for (const alias of group) labels.set(alias.toLowerCase(), group[0]);
const aliases = [...labels.keys()].sort((a,b) => b.length - a.length);
function alternatives(ja: boolean) {
  return aliases.filter(v => japanese.test(v) === ja)
    .map(v => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
}
// Share one pair of word boundaries across all Latin alternatives. At the
// same offset a mixed alias (web検索) can only be the longer of the two.
const conceptPattern = new RegExp(alternatives(true) + "|(?<![a-z0-9_])(?:" +
  alternatives(false) + ")(?![a-z0-9_])", "giu");
const bitPattern = /\b(2|3|4|8|16|32|64|128)\s*(?:ビット|[- ]?bits?\b)/gi;
function canonicalBits(text: string) {
  return text.replace(bitPattern, "$1-bit");
}
function conceptLabels(matches: string[]) {
  const out = new Set<string>();
  for (const alias of matches) {
    const v = labels.get(alias.toLowerCase());
    if (v) out.add(v);
  }
  return out;
}

export function planQuery(q: string): SearchPlan {
  const raw = normalize(q), text = canonicalBits(raw);
  const ja = japanese.test(raw);
  const concepts = [...conceptLabels(text.match(conceptPattern) ?? [])];
  const native = ja ? compactJapanese(q) : undefined;
  // Keep unknown nouns and identifiers. Do not translate operators, explicit
  // phrases or URLs, or silently replace unrecognised queries with broad keywords.
  let expanded = native || q;
  if (ja && !/(?:研究所|研究室|大学院|財団|博物館|技術院|府省|統計局|研究センター)/.test(raw) && !/["“”「」『』]|\b(?:site|filetype|intitle):|:\/\//i.test(raw)) {
    const variant = text.replace(conceptPattern, (s) => {
      const label = labels.get(s.toLowerCase());
      return " " + (label && japanese.test(s) ? label : s) + " ";
    }).replace(/([\p{Script=Han}\p{Script=Katakana}])の(?=\s)/gu, "$1").trim().split(/\s+/u).filter(s =>
      !/^(?:の|を|に|は|と|や|が|で|な|へ|から|について|による|によって|に関する|とは|を調べて|を教えて)[。？?]?$/u.test(s)
    ).join(" ");
    if (variant.length <= 180 && variant && usableTranslation(variant)
        && [...variant].filter(c => japanese.test(c)).length < [...raw].filter(c => japanese.test(c)).length)
      expanded = variant;
  }
  const freshness = /最新|最近|速報|ニュース|本日|今日|直近|今週|今年|現時点|現在|\b(?:latest|recent|current|today|breaking|newest|news)\b/i.test(text);
  let intent: SearchPlan["intent"] = "web";
  if (/論文|査読|学術|研究|文献|系統的レビュー|\b(?:papers?|preprints?|research|arxiv|pubmed|doi|systematic review|academic|journal|study|studies|crossref)\b/i.test(text)) intent = "academic";
  else if (/ニュース|速報|報道|\b(?:news|headlines|breaking)\b/i.test(text)) intent = "news";
  else if (/政府|官公庁|統計|省庁|国勢調査|気象庁|法令|白書|自治体|オープンデータ|\b(?:e-stat|government|census|official statistics|open data)\b/i.test(text)) intent = "official";
  else if (/コード|実装|ライブラリ|プログラミング|開発者|リポジトリ|\b(?:github|npm|pypi|gitlab|repository|programming|python|typescript|javascript|rustlang|crate|api|sdk|source code|stack overflow)\b/i.test(text)) intent = "code";
  else if (/公式|\bofficial\b/i.test(text)) intent = "official";
  return { intent, japanese: ja, ...(native && { native }), expanded, concepts, freshness };
}

type Candidate = {
  title: string;
  snippet: string;
  source: string;
  score: number;
  providers: {engine: string; rank: number}[];
  published_at?: string | null;
};
type Counts = Map<string, number>;

const stopWords = new Set("a an the of in for to and by with is on at as how what which are from about do".split(" "));
function tokens(text: string): string[] {
  const out: string[] = [];
  for (const word of canonicalBits(text.toLowerCase()).match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々ー]+|[a-z0-9_]+(?:[.\-][a-z0-9_]+)*(?:\+\+|#)?|[\p{L}\p{M}\p{N}]+/gu) ?? []) {
    if (japanese.test(word)) {
      const chars = [...word];
      if (chars.length === 1) out.push(word);
      for (let i = 1; i < chars.length; i++) out.push(chars[i-1] + chars[i]);
    } else if (!stopWords.has(word)) {
      out.push(word);
      if (/[.-]/.test(word)) out.push(...word.split(/[.-]/));
    }
  }
  return out;
}
function counts(values: string[], relevant: Set<string>, m: Counts = new Map(), weight = 1) {
  for (const x of values) if (relevant.has(x)) m.set(x, (m.get(x) ?? 0) + weight);
  return m;
}
function lexicalScore(query: string[], doc: Counts, idf: Counts, relativeLength: number) {
  if (!query.length) return 0;
  const k1 = 1.3, b = 0.65;
  let numerator = 0, denominator = 0;
  for (const t of query) {
    const frequency = doc.get(t) ?? 0, weight = idf.get(t) ?? 0;
    numerator += weight * frequency * (1 + k1) /
      (frequency + k1 * (1 - b + b * relativeLength));
    denominator += weight * (1 + k1);
  }
  return denominator ? numerator / denominator : 0;
}
function cosine(words: string[], doc: Set<string>) {
  if (!words.length || !doc.size) return 0;
  let overlap = 0;
  for (const word of words) if (doc.has(word)) overlap++;
  return overlap / Math.sqrt(words.length * doc.size);
}
// Focus words distinguish the topic from date and format requests. Keep a
// lexical fallback for one-word searches such as "news" and "公式".
const modifiers = new Set(("what how does can why when where who whom should latest newest today new current recent news " +
  "documentation docs official example examples tutorial paper papers study studies research compare comparison compare " +
  "download about report reports please give show provide 最新 最近 今日 本日 速報 報道 論文 研究 文献 資料 公式").split(" "));
function focusTerms(terms:string[]) {
  const focused = terms.filter(t=>!modifiers.has(t));
  return focused.length ? focused : terms;
}
function coverage(terms:string[], words:Counts, title:Set<string>, path:Set<string>) {
  let value=0;
  for(const t of terms) value += title.has(t) ? 1 : words.has(t) ? .72 : path.has(t) ? .48 : 0;
  return value / Math.max(1,terms.length);
}
// Prefer a query label at the organisation level to the same label on
// an unrelated subdomain. This is a ranking hint, never a trust boundary.
function institution(host:string) {
  const n=/(?:^|\.)(?:gov|go|ac|edu|co|org|or|com|net|lg|ne)\.[a-z]{2}$/.test(host)?3:2;
  return host.split(".").slice(-n).join(".");
}
function titleKey(title:string) {
  return title.replace(/^\[[\d.v]+\]\s*/,"").replace(/\s*[\|｜—–]\s*.*/,"")
    .replace(/[\s\p{P}\p{S}]/gu,"");
}
const round = (x: number) => Math.round(x * 1e6) / 1e6;

export function rerank<T extends Candidate>(query: string, items: T[], mode: string, intent?: string): (T & {signals: Record<string, number>})[] {
  if (!items.length) return [];
  const plan = planQuery(query);
  const raw = normalize(query).toLowerCase();
  const topic = intent || plan.intent;
  const entity = normalize(namedSubject(query)).toLowerCase();
  const otherLanguage=topic==="code"?"":foreignTopic(query);
  const topicWords=otherLanguage?focusTerms([...new Set(tokens(otherLanguage))]):[];
  const explicitYear = /(?:19|20)\d{2}/.test(raw);
  const organization = new Set(raw.match(/[a-z][a-z0-9-]{2,}/g)?.filter(w=>!stopWords.has(w)&&!modifiers.has(w)) || []);
  const namedHost = raw.match(/\bsite:([a-z\d.-]+)/)?.[1]?.replace(/^www\./,"");
  const years = new Set(raw.match(/\b(?:19|20)\d{2}\b/g) ?? []);
  const checkArchive = !explicitYear && !/過去|歴史|アーカイブ|archive|history/.test(raw);
  const paths = new Set<string>();
  const urls = items.map(item => {
    try {
      const u = new URL(item.source);
      if (checkArchive) paths.add(u.hostname + u.pathname.replace(/\/$/,""));
      return u;
    } catch { return null; }
  });
  const primary = [...new Set(tokens(raw))];
  const nativeWords = plan.native && plan.native !== query
    ? [...new Set(tokens(normalize(plan.native).toLowerCase()))] : [];
  const secondary = plan.expanded !== query && !japanese.test(plan.expanded) ? [...new Set(tokens(plan.expanded))] : [];
  const focus=focusTerms(nativeWords.length ? nativeWords : primary), translatedFocus=focusTerms(secondary);
  // Keep the length of the entire token stream for BM25, but only count
  // terms consulted by lexical scoring, native coverage or foreign coverage.
  const relevant = new Set([...primary, ...secondary, ...focus, ...topicWords]);
  const single = primary.filter(t => [...t].length === 1 && japanese.test(t));
  const fast = mode.toLowerCase() === "fast";
  const deep = /^(?:deep|research)$/i.test(mode);
  const useConcepts = !fast && plan.concepts.length > 0;
  const queryVector = deep && useConcepts ? embedAliases(canonicalBits(raw).match(conceptPattern) ?? []) : null;
  const draftPattern = /\b(?:draft|preliminary|proposed)\b|草案|暫定/;
  const checkDraft = !draftPattern.test(raw);
  const finalOrgs = new Set<string>();
  const frequency: Counts = new Map();
  let totalLength = 0, maxRrf = 0;
  const now = Date.now(), thisYear = new Date(now).getUTCFullYear();
  const timeSensitive=plan.freshness || topic==="news";
  const candidates = items.map((item, index) => {
    const title = normalize(item.title.slice(0, 512)).toLowerCase();
    const body = normalize(item.snippet.slice(0, 1024)).toLowerCase();
    const heading = tokens(title), snippet = tokens(body);
    const words = counts(heading, relevant, counts(snippet, relevant), 2.25);
    for (const term of single) {
      if (title.includes(term)) words.set(term, 2.25);
      else if (body.includes(term)) words.set(term, 1);
    }
    for (const word of words.keys()) frequency.set(word, (frequency.get(word) ?? 0) + 1);
    const length = Math.max(1, heading.length + snippet.length);
    totalLength += length;
    const rrf = Number.isFinite(item.score) ? Math.max(0,item.score) : 0;
    maxRrf = Math.max(maxRrf, rrf);
    let host = "", path="", parentAvailable=false, suspectCatalog=false;
    const u = urls[index];
    if (u) {
      host=u.hostname.replace(/^www\./, "");
      path=u.pathname.toLowerCase();
      if (checkArchive) {
        const prefix=u.pathname.match(/^(.*)\/(?:19|20)\d{2}(?:\/|$)/)?.[1];
        parentAvailable=prefix!=null && paths.has(u.hostname+prefix);
      }
      suspectCatalog=/^\?[\w-]{1,3}=\d{8,}$/.test(u.search)&&u.pathname==="/";
    }
    const org=institution(host);
    const labelMatch=organization.has(org.split(".")[0]) &&
      !/^(?:docs|blog|info|org|news|gov|edu|www|data|search|web|online|science|space|download)\./.test(org);
    const headingWords=new Set(heading);
    const pathWords=new Set(tokens(path.slice(0,320).replace(/[-_/.]+/g," ")));
    const topical=Math.max(coverage(focus,words,headingWords,pathWords),
      coverage(translatedFocus,words,headingWords,pathWords)*.97,
      coverage(topicWords,words,headingWords,pathWords)*.99);
    const japaneseMatch=plan.japanese && japanese.test(title);
    const published = timeSensitive && item.published_at ? Date.parse(item.published_at) : NaN;
    let yearMatch = false, dated = false;
    if (years.size || (timeSensitive && !explicitYear && !Number.isFinite(published))) {
      const matchedYears = (title+" "+path).match(/(?:^|[^\d])(?:19|20)\d{2}(?!\d)/g)?.map(x=>x.slice(-4))??[];
      for(const m of path.matchAll(/\/((?:19|20)\d{2})(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:\/|\.|$)/g))matchedYears.push(m[1]);
      yearMatch=years.size>0&&matchedYears.some(y=>years.has(y));
      dated=matchedYears.length>0&&matchedYears.every(y=>Number(y)<thisYear-1);
    }
    // Sparse cosine uses canonical labels, while the neural model needs the
    // original aliases in encounter order. Both can share a single scan.
    const matches = useConcepts ? (title + " " + body).match(conceptPattern) : null;
    const concepts = matches ? conceptLabels(matches) : null;
    const concept = concepts ? cosine(plan.concepts, concepts) : 0;
    const similarity = queryVector && matches && concepts?.size ?
      embeddingCosine(queryVector, embedAliases(matches)) : null;
    if (checkDraft && topical > .3 && /\b(?:final|approved|adopted)\b|最終|採択/.test(title))
      finalOrgs.add(org);
    const academic = /(^|\.)(arxiv\.org|doi\.org|ac\.jp|edu|europepmc\.org)$/.test(host) ||
       /^(research|publications|journals?|proceedings)\./.test(host) ||
       item.providers.some(p=>["crossref","epmc","arxiv","openalex","datacite"].includes(p.engine));
    const agency=/(^|\.)(go\.jp|lg\.jp|gov(?:\.[a-z]{2})?|int)$/.test(host);
    const documentation=/^(docs?|developer|documentation|manual|reference)\./.test(host) ||
      /\/(?:docs?|reference|manual|documentation)\//.test(path);
    const sourceStrength=Math.max(
      namedHost&&(host===namedHost||host.endsWith("."+namedHost)) ? .62 : 0,
      labelMatch ? (agency || documentation ? .48 : .33) : 0,
      agency ? (topic==="official"||topic==="news" ? .37 : .19) : 0,
      academic ? (topic==="academic" ? .37 : .10) : 0,
      documentation ? (topic==="code"||topic==="official" ? .35 : .13) : 0);
    const archive=checkArchive && (parentAvailable || /\/(?:old|obsolete|legacy|deprecated)\//.test(path));
    return {item, title, body, index, words, length, rrf, host, org, concept, similarity, sourceStrength, archive,
      suspectCatalog, topical, japaneseMatch, yearMatch, dated, published};
  });
  const idf: Counts = new Map();
  for (const t of new Set([...primary, ...secondary])) {
    const n = frequency.get(t) ?? 0;
    idf.set(t, Math.log1p((items.length - n + 0.5) / (n + 0.5)));
  }
  const meanLength = Math.max(1,totalLength / items.length);
  const preferEntity = entity.length >= 3 && !otherLanguage && (japanese.test(entity) || entity.includes(" ")) && candidates.some(d=>d.topical>=.25 && d.title.includes(entity));
  const rrfWeight = fast ? 0.45 : deep ? 0.18 : 0.25;
  const conceptWeight = useConcepts ? (deep ? 0.28 : 0.21) : 0;
  const freshWeight = timeSensitive ? 0.12 : 0;
  const lexicalWeight = 1 - rrfWeight - conceptWeight - freshWeight - 0.1;
  const scored = candidates.map(d => {
    const bm25 = lexicalScore(primary, d.words, idf, d.length / meanLength);
    const variant = lexicalScore(secondary, d.words, idf, d.length / meanLength);
    const lexical = Math.max(bm25, 0.95 * variant);
    const {concept, similarity, published} = d;
    const phrase = raw && d.title.includes(raw) ? 1 : raw && d.body.includes(raw) ? 0.5 : 0;
    const freshness = timeSensitive && published <= now ?
      Math.exp(-(now-published) / ((topic === "news" ? 7 : 90) * 86400000)) : 0;
    // Reserve at most four points of the existing concept weight. If no
    // embedding is available, preserve the original sparse score exactly.
    const neuralWeight = similarity === null ? 0 : 0.04;
    const neural = Math.max(0, similarity ?? 0);
    const base = rrfWeight * (maxRrf ? d.rrf/maxRrf : 0) + (conceptWeight - neuralWeight) * concept + neuralWeight * neural +
      lexicalWeight * lexical + 0.1 * phrase + freshWeight * freshness;
    // Weight supporting evidence by coverage, never by the host alone.
    const relevance=Math.max(d.topical,concept*.65);
    const match=d.sourceStrength*relevance;
    const stale = timeSensitive && !explicitYear && (Number.isFinite(published) ?
      published < now-((topic==="news"?120:730)*86400000) : d.dated);
    const draft = finalOrgs.has(d.org) && draftPattern.test(d.title);
    const penalty = d.archive ? .38 : d.suspectCatalog ? .30 : stale ? .32 : draft ? .35 : 0;
    // Documents covering only generic query modifiers should not inherit a
    // large prior from a high rank in one loosely matching engine.
    const grounded = (.72*base+.28*d.topical)*(.54+.46*relevance);
    const language=d.japaneseMatch ? .055*relevance : 0;
    const year=d.yearMatch ? .10*relevance : 0;
    const entitySignal=!preferEntity ? 0 : d.title.includes(entity) ? .125*relevance : d.body.includes(entity) ? .02*relevance : -.36;
    const parts=preferEntity ? d.title.split(/\s*[|｜—–]\s*/) : null;
    const imprint = parts && parts.length>1 && parts.at(-1)===entity &&
      tokens(parts[0]).some(t=>focus.includes(t)&&!entity.includes(t)) ? .19*relevance : 0;
    const adjusted=(grounded+(1-grounded)*Math.min(1,match+imprint+language+year+Math.max(0,entitySignal)))*(1-penalty)*(1+Math.min(0,entitySignal));
    return {item:d.item, index:d.index, title:d.title, host:d.host, org:d.org, base:adjusted,
      signals: {entity:round(entitySignal),imprint:round(imprint),source_match:round(match), url_penalty:penalty,
      coverage:round(d.topical), language:round(language), year:round(year), stale:stale?1:0,
      rrf:d.rrf, bm25:round(bm25), variant:round(variant),
      cosine:round(concept), neural:round(neural), neural_weight:neuralWeight, phrase, freshness:round(freshness), diversity:0}};
  }).sort((a,b) => b.base - a.base || a.index - b.index);
  // Without diversity the rounded scores preserve the existing base order,
  // including its tie-break for different bases that round to the same score.
  if (fast) return scored.map(d => ({...d.item, score:round(d.base), signals:d.signals}));
  // Demote repeat hosts and matching headlines. Retain every provider and URL.
  const seen = new Map<string,number>(), groups = new Set<string>(), headlines = new Set<string>();
  return scored.map(d => {
    const count = seen.get(d.host) ?? 0;
    const repeat = d.host && count ? Math.min(.38,(deep ? .115 : .08) + (count-1)*.09) :
       d.org && groups.has(d.org) ? .05 : 0;
    const headline = titleKey(d.title);
    const duplicate = headline.length >= 8 && headlines.has(headline) ? .25 : 0;
    seen.set(d.host, count+1); groups.add(d.org);
    if (headline.length >= 8) headlines.add(headline);
    d.signals.diversity = repeat + duplicate;
    return {...d.item, score: round(d.base * (1 - d.signals.diversity)), signals:d.signals};
  }).sort((a,b) => b.score - a.score);
}
