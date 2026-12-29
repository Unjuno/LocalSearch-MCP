// Opt-in metadata only. No URL generation, network access, or body excerpts.
export type RecordRow = { source: string; title: string; language: "ja" | "en" };
export function validateCatalog(input: unknown): RecordRow[] {
  if (!Array.isArray(input) || input.length > 2000) throw Error("Expected up to 2000 rows");
  const seen = new Set<string>();
  return input.map((row, index) => {
    const fail = () => {
      throw Error("Invalid or duplicate catalog entry " + (index + 1));
    };
    if (
      !row ||
      typeof row !== "object" ||
      Object.keys(row).sort().join() !== "language,source,title"
    )
      return fail();
    const { source, title, language } = row;
    if (
      typeof source !== "string" ||
      source.length > 600 ||
      !/^https:\/\/[a-z0-9.-]+\/[^?#\s\\]*$/.test(source) ||
      typeof title !== "string" ||
      title.length > 160 ||
      !title.trim() ||
      /[<>\p{C}]/u.test(title) ||
      !["ja", "en"].includes(language)
    )
      return fail();
    let url: URL;
    try {
      url = new URL(source);
    } catch {
      return fail();
    }
    if (
      url.href !== source ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(url.hostname) ||
      /\.(?:local|localhost|internal|lan|test|invalid|onion|home|arpa)$/.test(url.hostname) ||
      seen.has(source)
    )
      return fail();
    seen.add(source);
    return { source, title: title.trim(), language };
  });
}
const norm = (text: string) => text.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
const terms = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];

// The catalog is fixed for the lifetime of a bundled Worker. Store only title
// and URL metadata here. All query-specific data stays local to rankCatalog.
type Hits = Map<number, number>;
const japanese = /[一-龥ぁ-ヿ]/;
export function indexCatalog(rows: RecordRow[]) {
  const postings = new Map<string, Hits>();
  const titles = rows.map((row, id) => {
    const title = norm(row.title);
    // If both fields contain a term, the title takes precedence.
    for (const [field, weight] of [
      [norm(row.source.slice(8)), 0.5],
      [title, 1],
    ] as const) {
      for (const word of terms(field)) {
        let hits = postings.get(word);
        if (!hits) postings.set(word, (hits = new Map()));
        hits.set(id, weight);
      }
    }
    return title;
  });
  return { rows, titles, postings };
}

type Catalog = ReturnType<typeof indexCatalog>;
function lookup(index: Catalog, key: string): ReadonlyMap<number, number> {
  const hits = index.postings.get(key);
  if (!japanese.test(key)) return hits ?? new Map();
  // Japanese terms may be substrings of compounds. Never add these results
  // to the shared index, since the query need not be a catalog term.
  const matches = new Map(hits);
  index.titles.forEach((title, id) => {
    if (title.includes(key)) matches.set(id, 1);
  });
  return matches;
}

const stop = new Set(
  (
    "where is the official find show me a an can i what to of for in on please website site portal documentation reference " +
    "の を で に は が と も へ について 公式 サイト 情報 資料 文書 探 探す し て くだ さい 見 たい 調べ 調べる どこ"
  ).split(" "),
);
let segmenter: Intl.Segmenter | undefined;

export function rankCatalog(input: RecordRow[] | Catalog, query: string) {
  const phrase = norm(query);
  const keys = [...new Set(terms(phrase))];
  if (!keys.length || keys.length > 32) return [];
  const index = Array.isArray(input) ? indexCatalog(input) : input;
  const { rows, titles } = index;
  const ranked: { id: number; weight: number }[] = [];
  const columns = keys.map((key) => lookup(index, key));
  // Strict matches must appear in the shortest posting list.
  const shortest = columns.reduce((a, b) => (a.size <= b.size ? a : b));
  candidate: for (const id of shortest.keys()) {
    let score = 0;
    for (const column of columns) {
      const weight = column.get(id);
      if (!weight) continue candidate;
      score += weight;
    }
    const title = titles[id];
    const bonus = title === phrase ? 0.3 : title.includes(phrase) ? 0.15 : 0;
    ranked.push({ id, weight: (0.7 * score) / keys.length + bonus });
  }

  // Preserve strict term matching for terse keyword queries. Only natural
  // navigation requests qualify for the second, partial-match pass.
  if (
    !ranked.length &&
    /(?:\b(?:where|find|show|what|please|website|site|portal)\b|[？?]|の|について|を|で)/u.test(
      phrase,
    )
  ) {
    segmenter ??= new Intl.Segmenter("ja", { granularity: "word" });
    const segmented = [...segmenter.segment(phrase)]
      .filter((x) => x.isWordLike)
      .map((x) => x.segment);
    const words = [
      ...new Set(segmented.filter((x) => !stop.has(x) && (x.length > 1 || /^[a-z0-9]$/u.test(x)))),
    ];
    if (!words.length || words.length > 32) return [];
    const scores = new Map<number, { count: number; sum: number }>();
    let total = 0;
    for (const key of words) {
      const hits = lookup(index, key);
      const rarity = 1 + Math.log((rows.length + 1) / (1 + hits.size));
      total += rarity;
      for (const [id, weight] of hits) {
        let score = scores.get(id);
        if (!score) scores.set(id, (score = { count: 0, sum: 0 }));
        score.count++;
        score.sum += weight * rarity;
      }
    }
    for (const [id, score] of scores) {
      if (score.count / words.length > 0.5) ranked.push({ id, weight: 0.65 * (score.sum / total) });
    }
  }
  return ranked
    .sort((a, b) => {
      const left = rows[a.id],
        right = rows[b.id];
      return (
        b.weight - a.weight ||
        left.title.length - right.title.length ||
        (left.source < right.source ? -1 : left.source > right.source ? 1 : 0)
      );
    })
    .slice(0, 10)
    .map(({ id, weight }) => ({
      ...rows[id],
      project: new URL(rows[id].source).hostname,
      weight,
    }));
}
