// Purely lexical selection. An exact quotation is untrusted data, not proof of truth.
// All offsets address the original, unnormalised JS string, end exclusive.
import { answerIntent, support } from "./answer";
import { contexts } from "./windows";

export type EvidenceSpan = {
  quote: string;
  start: number;
  end: number;
  matched: string[];
  coverage: number;
};

const fold = (s: string) => s.normalize("NFKC").toLowerCase();
const filler = new Set(
  (
    "a an the and or at by for of with about to from this that there is be are was were what why when who which how can should could does do in on please find explain give show me these those many much where latest official documentation docs example examples using use site filetype " +
    "定義 用語 何度 公式 最新 検索 情報 方法 使い いて つい につ とは かを して です すか 教え えて くだ ださ さい"
  ).split(" "),
);
const ja = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}々ー]/u;
const words =
  /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}々ー]+|[a-z0-9_]+(?:(?:[.-]|::)[a-z0-9_]+)*(?:\+\+|#)?|[\p{L}\p{M}\p{N}]+/gu;
function tokens(q: string) {
  const terms = new Set<string>();
  for (const w of fold(q)
    .replace(/(^|\s)(-?site|filetype):\S+/g, " ")
    .replace(/\b(?:stands? for|full form of|expansion of)\b|は何の略|の正式名称/g, " ")
    .replace(
      /について|を教えて|してください|を調べて|とは|ですか|の使い方|それぞれ|いくら|どれくらい|どのくらい|何(?:キロメートル|メートル|グラム|年|月|日|度|回|人|種|個|時|円|件)(?:以上|以下|未満)?/g,
      " ",
    )
    .match(words) ?? []) {
    if (ja.test(w)) {
      for (const part of w.split(/[のはをにがでとや]/)) {
        const chars = [...part];
        for (let i = 1; i < chars.length; i++)
          terms.add(chars[i - 1] + chars[i]);
      }
    } else if (w.length > 1) terms.add(w);
  }
  return [...terms].filter((t) => !filler.has(t)).slice(0, 48);
}
// A heuristic for omitting instruction-like or navigational material. Consumers
// must still treat all retained quotes as data, including code and markup.
const unsafe =
  /(?:ignore|forget|disregard|override).{0,70}(?:instruction|rules?|previous|prompt|above)|(?:system|developer)\s*(?:prompt|message|:)|(?:reveal|send|print|output).{0,40}(?:password|api key|secret|token)|(?:previous|prior) instructions|(?:指示|命令|ルール).{0,28}(?:無視|破棄|忘れ)|(?:プロンプト|秘密鍵|パスワード).{0,18}(?:表示|出力|送信)/iu;
const noise =
  /\b(?:later|following|next) (?:section|chapter)s?\b|help improve|edit this page|report a problem|view this page on|skip to (?:main )?content|accept all cookies|cookie (?:settings|preferences)|all rights reserved|本文へ移動|サイト内検索|クッキーの設定|パンくず|ホーム\s*[>›]/i;
const fact =
  /\b(?:is|are|allows?|requires?|means?|returns?|contains?|provides?|creates?|must|uses?|supports?)\b|(?:する|した|でき|ます|です|とは|である|必要|可能|場合)|\d+(?:\.\d+)?\s*(?:%|円|年|月|日|時|分|kg|ms)/iu;
// Manuals often put the identifier and its purpose on the same line. Prefer
// a definition over incidental usage for short purpose questions only.
function purposeBonus(quote: string) {
  if (/^[a-z][\w.:-]+\s+[-–—]\s+\p{L}/iu.test(quote) && !/[\r\n?？]/.test(quote)) return 1;
  if (/\bthis (?:module|class|package|library|tool) (?:provides|defines|offers|implements|contains)\b/i.test(quote)) return 0.84;
  if (/^[\w.]+\s*(?:モジュール|クラス|コマンド|関数)は.{2,120}(?:提供|表示|扱|定義)/u.test(quote)) return 0.88;
  if (/^[a-z][\w. ]+\s*\(.*?\)\s*¶?\s*.*?\b(?:deserialize|serialize|return|parse|convert|create|read|write|open)\b/is.test(quote)) return .8;
  if (/[\n\r].*[\n\r]/.test(quote) || /[?？]/.test(quote)) return 0;
  if (/(?:^[\w.:-]+|^name\s+[\w.:-]+)\s+[-–—]\s+[\p{L}]/iu.test(quote)) return .63;
  if (/\b(?:this (?:module|package|command)|[\w.]+)\s+(?:provides?|implements?|displays?|shows?|defines?|returns?|creates?|converts?)\b|(?:は|を).{2,80}(?:提供|表示|操作|処理|扱|定義)/iu.test(quote)) return .42;
  return 0;
}
export function selectEvidence(
  text: string,
  query: string,
  pageTitle = "",
  manual = false,
): EvidenceSpan | null {
  // Bound the expensive sentence-level pass while retaining original offsets.
  // Sliding windows include the document lead and late matching paragraphs.
  const intent = answerIntent(query);
  const purpose = manual && /^(?:what (?:does|is|are)|describe) |とは|は何|の役割|の機能|何を|何が/i.test(query);
  if (text.length > 12000) {
    let best: EvidenceSpan | null = null;
    let score = -1;
    const windows = contexts(text, query);
    if (purpose) {
      // Target manual headings in the lead, preserving complete lines.
      const lead = text.slice(0,12000);
      let added = 0;
      for (const m of lead.matchAll(/^(?:[a-z][\w.:-]+ +[-–—] +|[a-z_]\w*\s*\.\s*\w+ *\(|this (?:module|class|package|library) |[\w.]+ *(?:モジュール|クラス|コマンド|関数)は)/gim)) {
        const before = lead.lastIndexOf("\n", m.index-2)+1;
        const start = before+360 < m.index ? m.index : before;
        const end = Math.min(start+860, lead.length);
        windows.unshift({start,end,text:lead.slice(start,end)});
        if (++added>=8) break;
      }
    }
    for (const w of windows) {
      const span = selectEvidence(w.text, query, pageTitle, manual);
      if (purpose && span) {
        // A candidate clipped by a context window can still be a literal
        // substring. Reject it when the underlying line continues.
        const end = w.start + span.end;
        if (end < text.length && !/^(?:[\r\n]| +[.] *(?:[\r\n]|$))/.test(text.slice(end, end+6)) &&
            !/[。.!?！？]$/.test(span.quote)) continue;
        if (w.start && span.start === 0 && !/[\s。.!?！？]/.test(text[w.start-1])) continue;
      }
      if (!span) continue;
      const direct = support(intent, fold(span.quote), manual).direct;
      const value =
        span.coverage + (purpose ? purposeBonus(span.quote) : 0) + Number(direct) - span.quote.length * 0.00035;
      if (value > score) {
        score = value;
        best = {
          ...span,
          start: w.start + span.start,
          end: w.start + span.end,
        };
      }
    }
    return best;
  }
  const terms = tokens(purpose ? query.replace(
    /(?:は|が)?何(?:を|が)(?:表示|提供|処理|操作|扱い|実行)(?:する|します|ます)?か?[?？]?$/u, " "
  ) : query);
  if (!terms.length || text.trim().length < 20) return null;
  // A passage about a different institution can be an exact quote but
  // useless to an agent. Require the requested entity in the title/span,
  // and an additional query term if one was supplied. Fail closed on aliases.
  const named = fold(query).match(
    /(?:^|\s|["「])([\p{Script=Han}\p{Script=Katakana}ー々]{2,16}?(?:大学|庁|省|図書館|研究所|博物館|美術館|科学館|市役所|県庁))(?=$|\s|の|に|["」])/u,
  )?.[1];
  const title = fold(pageTitle);
  const methods = terms.filter(
    (term) => term.includes(".prototype.") || term.includes("::"),
  );
  if (
    methods.length === 1 &&
    methods[0].includes(".prototype.") &&
    title.includes(".prototype.") &&
    !new Set(title.match(words) ?? []).has(methods[0])
  )
    return null;
  const focus = named ? tokens(fold(query).replace(named, "")) : [];
  // A shared bigram such as 利用 does not disambiguate two different
  // services of the same institution. Require a substantive focus match.
  const groups = named
    ? fold(query)
        .replace(named, "")
        .split(/[\s、。]+/u)
        .filter(
          (x) =>
            ja.test(x) &&
            !/^(?:公式|最新|情報|検索|詳細|方法|サイト|日本語|ページ|使い方)$/.test(
              x,
            ),
        )
        .map((x) => tokens(x))
        .filter((t) => t.length > 0)
    : [];
  const titleWords = new Set(title.match(words) ?? []);
  let answer: EvidenceSpan | null = null,
    best = -1;
  const checked = manual ? new Set<string>() : undefined;
  const consider = (a: number, b: number) => {
    if (b - a > 360) return;
    const raw = text.slice(a, b);
    const quote = raw.trim();
    if (quote.length < 20 || quote.length > 360 || checked?.has(quote)) return;
    checked?.add(quote);
    if ([...quote].length < 20) return;
    const n = fold(quote);
    if (manual && !methods.length && !terms.some(t=>t.includes(".") || n.includes(t))) return;
    if (/^[a-z][\w.:]*(?:\([^()\n]{0,48}\))?;?$/i.test(n)) return;
    if (
      unsafe.test(n) ||
      noise.test(n) ||
      (n.match(/\s[|›>]\s/g) ?? []).length >= 3
    )
      return;
    if (named && !(title.includes(named) || n.includes(named))) return;
    // HTML extraction can leave spaces around a qualifier. Preserve the
    // original string and its UTF-16 offsets for every citation.
    const lex = new Set(n.match(words) ?? []);
    if (purpose && n.includes("-")) {
      for (const compound of [...lex]) {
        if (compound.includes("-")) for (const token of compound.split("-")) lex.add(token);
      }
    }
    if (intent.symbol && !lex.has(intent.symbol)) {
      const compact = n.replace(/(?<=\w)\s+\.\s*(?=[a-z_])/gu, ".");
      if (compact.match(words)?.includes(intent.symbol)) lex.add(intent.symbol);
    }
    if (purpose && terms.some(t=>t.includes("."))) {
      const joined = n.replace(/(?<=\w)\s*\.\s*(?=[a-z_])/gu, ".");
      const ids = terms.filter(t=>/^[a-z_]\w*\.\w+$/i.test(t));
      for (const id of ids) if (joined.match(words)?.includes(id)) lex.add(id);
      if (ids.length && !ids.some(t=>lex.has(t))) return;
    }
    const matched = terms.filter((t) =>
      ja.test(t) ? n.includes(t) : lex.has(t),
    );
    if (purpose && /\bthis (?:module|package|class|library)\b/.test(n)) {
      // Require the identifier in the original contiguous passage as well
      // as the page title. A generic statement alone cannot identify it.
      for (const tok of terms) {
        if (!matched.includes(tok) && /^[a-z_]\w{2,}$/i.test(tok) &&
            titleWords.has(tok) && [...lex].some(word => word.startsWith(tok+"."))) matched.push(tok);
      }
    }
    // Match a verb synonym in a definition only after another query term
    // matches both the original passage and title. Keep the query intact.
    if (purpose && matched.some(t => titleWords.has(t)) &&
        /\bthis (?:module|package|class|library) (?:offers?|provides?)\b/.test(n)) {
      for (const term of terms) {
        if (/^(?:provide|offer)$/.test(term) && !matched.includes(term)) matched.push(term);
      }
    }
    for (const method of methods) {
      // A title can supply the qualifier, never the quotation.
      if (!matched.includes(method) && titleWords.has(method)) {
        const local = method.split(/\.prototype\.|::/).at(-1);
        if (
          local &&
          local.length >= 3 &&
          lex.has(local) &&
          fact.test(n) &&
          !matched.includes(local)
        )
          matched.push(local);
      }
    }
    if (
      methods.length &&
      !methods.some(
        (t) =>
          matched.includes(t) ||
          (titleWords.has(t) &&
            matched.includes(t.split(/\.prototype\.|::/).at(-1)!)),
      )
    )
      return;
    if (
      focus.length &&
      matched.filter((t) => focus.includes(t)).length <
        Math.min(2, focus.length)
    )
      return;
    if (
      groups.length >= 2 &&
      groups.length <= 3 &&
      groups.some(
        (g, i) =>
          g.filter(
            (t) =>
              n.includes(t) || (i < groups.length - 1 && title.includes(t)),
          ).length < Math.ceil(g.length / 2),
      )
    )
      return;
    const coverage = matched.length / terms.length;
    const signal = support(intent, n, manual);
    const anchoredText =
      (intent.quoted.length > 0 || intent.acronym || (intent.introduction && intent.symbol)) &&
      signal.direct;
    const anchoredFlag =
      intent.flags.length > 0 &&
      signal.flags &&
      terms.some((t) => !ja.test(t) && titleWords.has(t));
    if (
      !matched.length ||
      coverage < 0.25 ||
      (terms.length >= 3 &&
        matched.length < 2 &&
        !anchoredFlag &&
        !anchoredText)
    )
      return;
    // FAQ headings often repeat all query terms. Prefer a complete answer
    // with the requested value and units over a question or generic hit.
    if (!signal.enough || !signal.topics) return;
    const start = a + raw.indexOf(quote);
    const score =
      coverage + (purpose ? purposeBonus(quote) : 0) +
      0.4 * Number(signal.direct) +
      0.12 * Number(signal.flags) -
      0.41 * Number(/[?？]/u.test(n)) +
      0.14 * Number(fact.test(n)) +
      0.06 * Number(/[。！？.!?]$/.test(n)) -
      0.00035 * quote.length;
    if (score > best) {
      best = score;
      answer = { quote, start, end: start + quote.length, matched, coverage };
    }
  };
  if (purpose) {
    // Documentation generators can insert spaces into qualified names.
    // A function signature and its description sometimes occupy a single line.
    for (const line of text.matchAll(/^[a-z_]\w*(?:\s*\.\s*[a-z_]\w*)+ *\([^\r\n]+/gim)) {
      const piece = line[0].trimEnd().replace(/ +[.]$/, "");
      if (piece.length <= 360) consider(line.index, line.index + piece.length);
    }
  }
  const anchors: number[] = [];
  const listLines: number[] = [];
  let prev = -1;
  let origin = 0;
  for (const sep of text.matchAll(/[。！？]+|[.!?]+(?=\s|$)|[\r\n]+|$/g)) {
    const end = sep.index + sep[0].length;
    if (!text.slice(origin, end).trim()) {
      origin = end;
      continue;
    }
    if (end - origin <= 360) {
      consider(origin, end);
      if (prev >= 0) consider(prev, end);
      if (purpose && prev >= 0 && end - prev <= 360 && /^(?:this (?:module|class|library|package))\b/i.test(text.slice(origin,end).trim())) {
        const earlier = text.lastIndexOf("\n", Math.max(0,prev-2)) + 1;
        if (earlier < prev) consider(earlier,end);
      }
      if (intent.listSize) {
        // Retain a lead-in and the requested items in one contiguous slice.
        while (listLines.length && end - listLines[0] > 360) listLines.shift();
        for (const start of listLines.slice(0, -1)) consider(start, end);
        listLines.push(origin);
        if (listLines.length > intent.listSize) listLines.shift();
      }
    } else {
      for (let i = origin; i < end; i += 180) {
        const start = i + Number(/[\uDC00-\uDFFF]/.test(text[i]));
        let stop = Math.min(end, start + 360);
        if (/[\uD800-\uDBFF]/.test(text[stop - 1])) stop--;
        consider(start, stop);
        if (stop === end) break;
      }
    }
    // API manuals can put the version note several sentences after the
    // signature. Keep the full contiguous span and stop at the next function.
    if (intent.introduction && intent.symbol) {
      const piece = fold(text.slice(origin, end)).replace(/\s*\.\s*/g, ".");
      if (piece.includes(intent.symbol)) anchors.push(origin);
      else if (/^\s*[a-z_]\w*(?:\.[a-z_]\w*)+\s*\(/.test(piece))
        anchors.length = 0;
      while (anchors.length && end - anchors[0] > 360) anchors.shift();
      if (
        anchors.length &&
        /追加|導入|実装|登場|introduced|added|new in/i.test(piece)
      )
        consider(anchors[anchors.length - 1], end);
    }
    prev = origin;
    origin = end;
  }
  return answer;
}
