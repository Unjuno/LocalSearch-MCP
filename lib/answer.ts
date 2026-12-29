// Only return source text. The calling agent checks source suitability and meaning.
import type { EvidenceSpan } from "./evidence";

type Citation = EvidenceSpan & {
  source: string;
  title: string;
  content_hash: string;
  exact_match: boolean;
};
type Answer = {
  status: "extractive" | "abstain";
  text: string;
  evidence_indices: number[];
  reason: string;
};

const quantities: [RegExp, RegExp][] = [
  [
    /何年何月何日|何月何日|(?:which|what) date|on what day/i,
    /(?:\d{1,2}月\s*\d{1,2}日|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b\d{4}[-\/]\d\d?[-\/]\d\d?)/giu,
  ],
  [
    /何時何分|hour and minute|exact time|precise time/i,
    /(?:\d{1,2}\s*時\s*\d{1,2}\s*分|\b\d{1,2}:\d\d\b|\b\d{1,2}h\s*\d{1,2}m\b)/giu,
  ],
  [
    /何グラム|how many grams/i,
    /[0-9]+(?:[,.][0-9]+)?\s*(?:グラム|g\b|grams?\b)/giu,
  ],
  [
    /何メートル|how many met(?:er|re)s/i,
    /[0-9]+(?:[,.][0-9]+)?\s*(?:メートル|m\b|met(?:er|re)s?\b)/giu,
  ],
  [
    /何キロメートル|how many kilomet(?:er|re)s/i,
    /[0-9]+(?:[,.][0-9]+)?\s*(?:キロメートル|km\b|kilomet(?:er|re)s?\b)/giu,
  ],
  [
    /which (?:[a-z0-9+._\-]+ )?(?:version|release)|(?:何|どの)バージョン/i,
    /\b\d+\.\d+(?:\.\d+)?\b/gu,
  ],
  [
    /何度|何°c|how many degrees|what temperature/i,
    /[-+−]?\d{1,12}(?:\.\d{1,12})?\s*(?:°\s*[cf]?|度|degrees?)/giu,
  ],
  [
    /何%|何パーセント|what percentage/i,
    /\d{1,12}(?:\.\d{1,12})?\s*(?:%|パーセント|percent)/giu,
  ],
  [
    /何円|いくら|how much (?:does|is).{0,60}cost/i,
    /(?:[$¥£€]\s*\d[\d.,]*|[\d一二三四五六七八九十百千万億,.]{1,30}\s*(?:円|dollars?|yen|euros?))/giu,
  ],
  [
    /何年に|西暦何年|何年(?:ですか|でしょうか|か|[。?]|$)|(?:in )?what year|which year/i,
    /(?:\b\d{4}\b|(?:令和|平成|昭和|大正|明治)(?:元|\d+)年)/giu,
  ],
  [
    /何時(?:ごろ|頃)?(?:から|まで|に|ですか)|開館時間|開店時間|what time/i,
    /(?:(?:午前|午後)?[\d一二三四五六七八九十]{1,6}時|\d{1,2}[:.]\d{2}|\d{1,2}\s*[ap]m)/giu,
  ],
  [
    /how many/i,
    /(?:\d(?:[,.]?\d){0,23}|[一二三四五六七八九十百千万億]{1,24}(?:個|台|人|件|回|冊|種|つ)|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)/giu,
  ],
];
export function answerIntent(query: string) {
  const q = query
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(?:^|\s)-?(?:site|filetype):\S+/g, " ");
  const counter = q.match(/何(個|台|人|件|回|冊|種類|つ)/)?.[1];
  // Only a known counter character is interpolated. Dates and page numbers
  // should not be counted as people or objects.
  const units = counter
    ? new RegExp(
        "[0-9一二三四五六七八九十百千万億][0-9一二三四五六七八九十百千万億,.]{0,23}\\s*" +
          counter,
        "gu",
      )
    : quantities.find(([test]) => test.test(q))?.[1];
  const pair = q.match(
    /([\p{Script=Han}\p{Script=Katakana}ー]{2,20})と([\p{Script=Han}\p{Script=Katakana}ー]{2,20})(?=は|に|が|の|を|それぞれ|[、,？?\s]|$)/u,
  );
  const acronym =
    q.match(/\b([a-z]{2,10})\s+stand(?:s)?\s+for\b/)?.[1] ??
    q.match(/\b(?:full form|expansion) of (?:the acronym )?([a-z]{2,10})\b/)?.[1] ??
    q.match(/\b([a-z]{2,10})(?:は何の略|の正式名称)/)?.[1];
  const requestedList = q.match(
    /\b(?:what are|which|list|name|enumerate) (?:the )?(two|three|four|five|[2-5])\s+\w+\b/,
  )?.[1];
  return {
    units,
    acronym,
    listSize: requestedList
      ? Number(requestedList) || ["", "", "two", "three", "four", "five"].indexOf(requestedList)
      : 0,
    quoted: Array.from(
      q.matchAll(
        /(?:「([^」]{1,64})」|『([^』]{1,64})』|"([^"]{1,64})"|“([^”]{1,64})”)/gu,
      ),
      (m) => (m[1] || m[2] || m[3] || m[4]).trim(),
    ).filter(Boolean),
    range: /何時(?:頃|ごろ)?から.{0,20}何時/.test(q),
    longOption:
      /\b(?:which|what)\b.{0,36}\blong (?:flag|option)\b|どのロングオプション/i.test(
        q,
      ),
    optionValue: /\blong (?:flag|option)\b.{0,40}\bvalue\b/.test(q),
    namedAfter:
      /\b(?:gave|gives?) (?:its|their|the) name to\b|\bnamed after\b|名前の由来/.test(
        q,
      ),
    requiresDays: /\b(?:period in days|how many days)\b|何日間/.test(q),
    years: [
      ...new Set(
        [
          ...q.matchAll(/(?<![\d.])((?:1[6-9]|20|21)\d{2})(?=年|\b)(?!\.\d)/gu),
        ].map((m) => m[1]),
      ),
    ],
    final:
      /確定|実績|実測|確報|final count|confirmed (?:total|number)|actual (?:number|value)/i.test(
        q,
      ),
    utc: /\butc\b/i.test(q),
    parameter: q.match(
      /\bdefault\s+(?:value\s+(?:of|for)\s+)?[\x60'"]?(?!value\b|for\b|of\b|in\b)([a-z_]\w{1,34})\b/,
    )?.[1],
    symbol: q.match(/\b[a-z_]\w*(?:\.[a-z_]\w*)+\b/)?.[0],
    introduction:
      /(?:追加|導入|実装|登場).{0,28}(?:どの|何)バージョン|(?:どの|何)バージョン.{0,28}(?:追加|導入|実装|登場)/.test(
        q,
      ) ||
      /\b(?:which|what)\b.{0,48}\b(?:release|version)\b.{0,35}\b(?:introduce[ds]?|first|added)\b/.test(
        q,
      ),
    fullDate: /何年何月何日/.test(q),
    firstEvent:
      (/(?:初めて|最初|初回|第1回|初の|初開催|初実施)/.test(q) &&
        /いつ|何年|何月|何日|時期|年代/.test(q)) ||
      /\b(?:when|which year|what year|what date)\b.*\b(?:first|inaugural|earliest)\b/.test(
        q,
      ),
    edition: q.match(
      /\b(?:version|release|[a-z][\w+-]{1,24})\s+v?(\d{1,3}\.\d{1,3}(?:\.\d{1,3})?)\b(?!.?(?:kg|km|m|grams?|meters?|%|degrees?|seconds?|dollars?)\b)/i,
    )?.[1],
    pair: pair ? pair.slice(1) : [],
    plural: /それぞれ|respectively/.test(q),
    flags: [...new Set(q.match(/--[a-z][a-z0-9-]*/g) ?? [])],
  };
}
type Intent = ReturnType<typeof answerIntent>;

// Require an actual expansion, not a use of the abbreviation near a fact.
// Matching is bounded to the words adjacent to the defining punctuation.
function expands(claim: string, abbr: string) {
  const matches = (phrase: string, reversed: boolean) => {
    const words = phrase.match(/[a-z]+/g) ?? [];
    if (reversed) words.reverse();
    for (const skipConnectors of [false, true]) {
      let initials = "";
      for (const w of words) {
        if (skipConnectors && /^(?:of|and|the|for|in|to)$/.test(w)) continue;
        initials = reversed ? w[0] + initials : initials + w[0];
        if (initials.length >= abbr.length) break;
      }
      if (initials === abbr) return true;
    }
    return false;
  };
  // abbr consists exclusively of 2–10 ASCII letters from answerIntent.
  for (const hit of claim.matchAll(new RegExp("\\b" + abbr + "\\b", "gu"))) {
    const before = claim.slice(Math.max(0, hit.index - 150), hit.index);
    const after = claim.slice(hit.index + abbr.length, hit.index + abbr.length + 150);
    if (/^\s*\)/.test(after) && /\(\s*$/.test(before)) {
      const phrase = before.replace(/\(\s*$/, "").split(/[.?!:;。\n]/).at(-1)!;
      if (matches(phrase, true)) return true;
    }
    const phrase = after.match(
      /^\s*(?:\(|[:,]\s*|stands? for\s+|is (?:an? )?(?:acronym|abbreviation) for\s+|は\s*)([^)\n.?!:;。]{3,140})/u,
    )?.[1];
    if (phrase && matches(phrase, false)) return true;
  }
  return false;
}

// A question that requests a set needs a visible enumeration. This is a
// lower bound on structure, not a semantic validation of each member.
function enumerates(claim: string, count: number) {
  const block = claim.split(/:\s*/u);
  const items = (s: string) =>
    s.split(/(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+|\n+)/u)
      .filter(x => /[\p{L}\p{N}]/u.test(x)).length;
  if (block.length === 2) return items(block[1]) >= count;
  if (claim.includes("\n")) {
    const lines = claim.split(/\n+/).filter(x => x.trim());
    return lines.length > count || (lines.length >= count && lines.every(x => /^\s*(?:[-•*]|\d+[.)])/.test(x)));
  }
  return items(claim) >= count;
}

const relation =
  /\b(?:is|are|was|were|means?|stands? for|refers? to|called|defined|returns?|represents?|provides?|contains?|allows?|requires?|uses?|creates?|defines?|takes?|gives?|shows?|displays?|reports?|includes?|produces?|adds?|must|will|can|may|should|supports?|runs?|writes?|starts?|prints?|lists?|emits?|enables?|disables?|omits?|sets?|outputs?)\b|(?:と(?:いい|いっ|する|定め|呼)|意味する|指します|とは|ます|です|である|必要|可能|できます|される|となる|による|する。|した。|以上|以下|未満|超え)/iu;
const questionOnly = /(?:\?|ですか。?|でしょうか。?)$/u;
const noAnswer =
  /(?:情報|根拠|資料|データ|回答)(?:は|が)(?:ありませ|不足|不明)|定義されていない|\b(?:not (?:known|specified|available|defined)|no information|unknown|see (?:also|below|above))\b/iu;

export function support(intent: Intent, normalized: string, manual = false) {
  // Exclude the leading FAQ question when evaluating the answer predicate.
  const claim = normalized.replace(/^[^?]{1,180}\?\s*/u, "");
  const values = intent.units ? (claim.match(intent.units) ?? []) : [];
  const assigned =
    !!intent.parameter &&
    new RegExp("\\b" + intent.parameter + "\\s*[:=]\\s*[^\\s,)]+", "u").test(
      claim,
    );
  const symbol = intent.symbol && (intent.parameter || intent.introduction);
  const enough =
    (!intent.acronym || expands(claim, intent.acronym)) &&
    (!intent.listSize || enumerates(claim, intent.listSize)) &&
    intent.quoted.every((term) => claim.includes(term)) &&
    (!intent.range || (values.length >= 2 && /から|[~〜–]/.test(claim))) &&
    (!intent.longOption || /(?:^|[^\w-])--[a-z][\w-]+/.test(claim)) &&
    (!intent.optionValue ||
      /(?:^|[^\w-])--[a-z][\w-]+(?:\s*(?:\[?=\s*\S|\s+<\w+>))/.test(claim)) &&
    (!intent.namedAfter ||
      /(?:\bnamed (?:after|for|in (?:honou?r|memory) of)\b|\b(?:takes?|took|gave|gives?|derives?|gets?|got) (?:its|their|the) name\b|にちな|に由来|から名付)/i.test(
        claim,
      )) &&
    (!intent.requiresDays ||
      /\b\d+(?:\.\d+)?\s*(?:earth\s+)?days?\b|\d+(?:\.\d+)?日/.test(claim)) &&
    (!symbol || new Set(claim.replace(/(?<=\w)\s+\.\s*(?=[a-z_])/gu, ".")
      .match(/\b[a-z_]\w*(?:\.[a-z_]\w*)+\b/g) ?? []).has(intent.symbol!)) &&
    (!intent.firstEvent ||
      /(?:初めて|最初|初回|初の|初実施|初開催|第\s*(?:1|一)\s*回|始まった|開始され|創設|創始|\b(?:first|inaugural|earliest|began|started|founded)\b)/iu.test(
        claim,
      )) &&
    (!intent.parameter ||
      assigned ||
      (claim.includes(intent.parameter) &&
        /\bdefault(?:s|ed)?\b/.test(claim))) &&
    (!intent.introduction ||
      /\b(?:introduce[ds]?|first|added|since|as of|starting (?:in|with)|new in)\b|追加|導入|実装|登場/i.test(
        claim,
      )) &&
    (!intent.units ||
      values.length >= (intent.plural && intent.pair.length ? 2 : 1)) &&
    intent.years.every((year) => claim.includes(year)) &&
    (!intent.fullDate ||
      /(?:\d{4}|(?:昭和|大正|令和|平成|明治)(?:元|\d+))年/.test(claim)) &&
    (!intent.utc || /\b(?:utc|gmt)\b|協定世界時/i.test(claim)) &&
    !(
      intent.final &&
      (intent.years.some(
        (year) => Number(year) > new Date().getUTCFullYear(),
      ) ||
        /予測|推計|見込み|見通し|予定|projection|estimate|forecast|predicted/i.test(
          claim,
        ))
    );
  const topics = intent.pair.every((t) => normalized.includes(t));
  let flags = true;
  if (intent.flags.length) {
    const observed = new Set(normalized.match(/--[a-z][a-z0-9-]*/g) ?? []);
    flags = intent.flags.every((t) => observed.has(t));
  }
  const describes = manual && (
    /^[a-z][\w.:-]+\s+[-–—]\s+[a-z]{3,}\s+[^?\r\n]{12,}$/.test(claim) ||
    /\bthis (?:module|package|library|class) offers?\b/.test(claim) ||
    (/^[a-z_][\w. ]+\s*\(/.test(claim) &&
      /\b(?:deserialize|serialize|encode|decode|parse|convert|open|read|write)\b/.test(claim))
  );
  const fact = assigned || !!intent.acronym || relation.test(claim) || describes;
  const direct =
    !questionOnly.test(normalized) &&
    !noAnswer.test(normalized) &&
    enough &&
    topics &&
    flags &&
    (fact || !!values.length);
  return { direct, enough, topics, flags, values, fact };
}

const abstain = (reason: string): Answer => ({
  status: "abstain",
  text: "",
  evidence_indices: [],
  reason,
});

export function extractAnswer(
  query: string,
  evidence: readonly Citation[],
  manuals?: ReadonlySet<string>,
): Answer {
  if (!query.trim() || !evidence.length) return abstain("no_evidence");
  const intent = answerIntent(query);
  const flagContext = intent.flags.length
    ? query
        .toLowerCase()
        .split(/\s+/)
        .filter(
          (t) =>
            /^[a-z0-9_]{3,}$/.test(t) &&
            !/^(?:the|what|does|how|why|use|for)$/.test(t),
        )
    : [];
  const candidates = evidence
    .flatMap((e, index) => {
      // A version number mentioned on a different release's page may refer to an
      // unrelated change. Require the source or the cited claim to name the edition.
      if (intent.edition) {
        const matches = (value: string) =>
          (value.match(/\d+\.\d+(?:\.\d+)?/g) ?? []).some(
            (v) => v === intent.edition || v.startsWith(intent.edition + "."),
          );
        if (
          !matches(e.title + " " + new URL(e.source).pathname) &&
          !matches(e.quote)
        )
          return [];
      }
      const targeted =
        (intent.quoted.length > 0 || intent.acronym || (intent.introduction && intent.symbol)) &&
        support(intent, e.quote.normalize("NFKC").toLowerCase()).direct;
      const parameterMatch =
        intent.parameter &&
        e.quote.toLowerCase().includes(intent.parameter) &&
        /[a-z_]\w*\.[a-z_]\w*/i.test(query) &&
        (query.toLowerCase().match(/[a-z_]\w*\.[a-z_]\w*/g) ?? []).some(
          (term) => e.quote.toLowerCase().includes(term),
        );
      const anchoredFlag = flagContext.some((t) =>
        e.title
          .toLowerCase()
          .split(/[^a-z0-9_]+/)
          .includes(t),
      );
      // Caller compares quote to the specified slice of the source snapshot.
      if (
        e.exact_match !== true ||
        !/^https:\/\//i.test(e.source) ||
        !/^[a-f0-9]{64}$/.test(e.content_hash) ||
        !Number.isSafeInteger(e.start) ||
        e.start < 0 ||
        e.end !== e.start + e.quote.length ||
        e.quote.length > 360 ||
        [...e.quote].length < 20 ||
        !e.matched.length ||
        !(
          e.coverage >=
            (anchoredFlag || parameterMatch || targeted ? 0.25 : 0.4) &&
          e.coverage <= 1
        )
      )
        return [];
      const s = support(intent, e.quote.normalize("NFKC").toLowerCase(), manuals?.has(e.source));
      if (!s.direct) return [];
      return [{ index, e, values: s.values }];
    })
    .sort((a, b) => b.e.coverage - a.e.coverage || a.index - b.index);
  if (!candidates.length) return abstain("insufficient_verified_support");
  // Multiple quantities can refer to different entities. Leave those to the agent.
  if (
    intent.units &&
    new Set(
      candidates.flatMap(({ values }) =>
        values.length === 1 ? [values[0].replace(/\s/g, "")] : [],
      ),
    ).size > 1
  )
    return abstain("conflicting_quantities");
  const best = candidates[0];
  return {
    status: "extractive",
    text: best.e.quote,
    evidence_indices: [best.index],
    reason: "verbatim_snapshot_not_semantic_verification",
  };
}
