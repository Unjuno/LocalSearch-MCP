// Advisory, extractive audit of one frozen session. No score can assert entailment.
// Source coordinates are half-open offsets in the unnormalised UTF-16 body.
type Id = number | string;
type Document = { id: Id; title: string; body: string; revision?: number };
type Span = { id: Id; start: number; end: number; quote: string };
type Proposal = Span & { citations?: readonly Span[] };
type Requirement = {
  label: string; source?: Span | null; opposing?: readonly Span[]; conflict?: boolean;
};
type Options = { maxItems?: number; maxChars?: number; asOf?: string };
type Kind = "citation" | "context" | "qualification" | "alternative" | "denial";
type Piece = Span & { revision?: number; roles: string[]; kind: Kind };
type Signal = { role: string; value: string; negative: boolean };
type Unit = { pieces: Piece[]; signals: Signal[]; words: Set<string>; pinned: boolean };
const fold = (x: string) => x.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const deny = /(?:ではな|でありません|ではありません|取り消|取消|誤り|否定|禁止|不可)|\b(?:not|never|incorrect|denied|prohibited|withdrawn)\b/i;
const exception = /^(?:ただし|但し|なお、|例外|原則として|except\b|unless\b|however\b|only\b|subject to\b)/i;
const stale = /廃止|旧版|変更前|見送り|中止|予定|未定|\b(?:obsolete|draft|expired|previously|planned|proposed|cancelled)\b/i;
export const conditions = /\d{4}年(?:\d+月(?:\d+日)?)?|平日|土日|週末|休日|祝日|[月火水木金土日]曜|午前|午後|大人|成人|小学生|子ども|学生|非?会員|一般|団体|個人|[春夏秋冬](?:季|(?=の|に|は|$))|\b(?:weekdays?|weekends?|holidays?|adults?|children|students?|(?:non-)?members?|guests?|summer|winter|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|(?:バージョン|version\s*|\bv)\d+(?:\.\d+)*|\d+(?:歳|人|度)(?:以上|以下|未満|超)/gi;
const aliases: Record<string,string> = {
  平日:"weekday", 土日:"weekend", 週末:"weekend", 祝日:"holiday",
  月曜:"monday", 火曜:"tuesday", 水曜:"wednesday", 木曜:"thursday",
  金曜:"friday", 土曜:"saturday", 日曜:"sunday",
  夏:"summer", 夏季:"summer", 冬:"winter", 冬季:"winter",
  大人:"adult", 成人:"adult", 子ども:"children", 学生:"student", 会員:"member", 非会員:"non-member"
};
export function qualifiers(s: string) {
  const out = new Set((fold(s).match(conditions) ?? []).map(t =>
    aliases[t] ?? t.replace(/s$/, "").replace(/^(?:バージョン|version\s*)/,"v")));
  if(out.has("saturday") || out.has("sunday")) out.delete("weekend");
  return out;
}
function date(s: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) return "";
  const ms = Date.parse(s);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === s ? s : "";
}
// Boundaries are inclusive. Unknown dates cannot be used to reconcile versions.
function inPeriod(s: string, asOf: string) {
  const range = /(\d{4}-\d\d-\d\d)\s*(?:through|to|から|[~〜–—])\s*(\d{4}-\d\d-\d\d)/i.exec(s);
  if (!range) return true;
  return !!(asOf && date(range[1]) && date(range[2]) && range[1] <= asOf && asOf <= range[2]);
}
export function scoped(s: string, wants: Set<string>, asOf: string) {
  const observed = qualifiers(s);
  return !stale.test(s) && wants.size === observed.size &&
    [...wants].every(t => observed.has(t)) && inPeriod(fold(s), asOf);
}

// Only compare explicit scalar values from narrowly matched predicates.
// Local extraction never promotes any other snippet to an answer.
export const scalars = [
  { role:"定員", ask:/定員|収容人数|capacity|how many people/i,cue:/定員|収容|capacity|holds?/i,value:/[0-9,]+\s*(?:人|名|people\b|persons\b|seats\b)/gi },
  { role: "料金", ask: /利用料金|料金|何円|いくら|入場料|利用料|\b(?:price|fee|how much)\b/i,
    cue: /料金|入場料|利用料|費用|admission|\b(?:price|fee|costs?)\b/i, value: /(?:\d[\d,]*\s*(?:円|yen\b)|[$£€]\s*\d[\d,]*(?:\.\d+)?)/g },
  { role: "時刻", ask: /開館(?:時間|時刻)?|開場|開始時刻|受付時間|何時|\bwhat time\b/i, cue: /開館|開場|開始|受付|\bopens?\b/i,
    value: /(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*[ap]m)?|\d{1,2}時(?:\d{1,2}分|半)?/gi },
  { role: "秒数", ask: /何秒|\bhow many seconds\b/i, cue: /秒|seconds?/i, value: /\d+(?:\.\d+)?\s*(?:秒|seconds?)/gi },
  { role: "重量", ask: /体重|重さ|重量|\bweight\b/i, cue: /重さ|体重|重量|全重|\bweigh(?:s|t)?\b/i,
    value: /\d+(?:\.\d+)?\s*(?:kg\b|g\b|キログラム|グラム)/gi }
];
function valueOf(role: string, text: string) {
  const rule = scalars.find(s => s.role === role);
  if (!rule) return "";
  const matches = fold(text).match(rule.value);
  if (matches?.length !== 1) return "";
  const token = matches[0].replace(/[,\s]/g, "").replace(/キログラム/g,"kg").replace(/グラム/g,"g")
    .replace(/^0(?=\d:)/,"").replace(/seconds?$/,"秒");
  if(role==="重量") return String(Number.parseFloat(token)*(token.endsWith("kg")?1000:1))+"g";
  return token;
}
function terms(s: string) {
  const out = new Set<string>();
  for (const word of fold(s).match(/[a-z0-9]+|[\p{Script=Han}ぁ-んァ-ヶー]+/gu) ?? []) {
    if (/^[a-z0-9]/.test(word) || word.length <= 2) out.add(word);
    else for (let i = 0; i < word.length - 1; i++) out.add(word.slice(i, i + 2));
  }
  return out;
}
function similarity(a: Set<string>, b: Set<string>) {
  let common = 0;
  for (const word of a) if (b.has(word)) common++;
  return common / Math.max(1, a.size + b.size - common);
}
function clamp(n: number | undefined, fallback: number, cap: number) {
  return n == null || !Number.isFinite(n) ? fallback : Math.min(cap, Math.max(0, Math.floor(n)));
}
function valid(d: Document | undefined, s: Span): d is Document {
  return !!d && Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 0 &&
    s.end > s.start && s.end <= d.body.length && d.body.slice(s.start, s.end) === s.quote;
}
function same(a: Span, b: Span) {
  return a.id === b.id && a.start === b.start && a.end === b.end;
}
function piece(d: Document, s: Span, roles: string[], kind: Kind): Piece {
  // Never spread source records: raw search hits can carry URLs and private fields.
  return { id: d.id, start: s.start, end: s.end, quote: s.quote, revision: d.revision, roles, kind };
}
function adjacent(d: Document, s: Span) {
  const tail = d.body.slice(s.end, s.end + 340);
  const m = /^[。.!?！？]?\s*([^。!?！？\n]+(?:[。!?！？]|$))/.exec(tail);
  if (!m || m[1].length > 320 || !exception.test(m[1])) return;
  const start = s.end + m[0].length - m[1].length;
  return { id:d.id, start, end:start + m[1].length, quote:m[1] };
}

/** A hyperedge is either the whole cited group or one alternative plus
 * its adjacent exception. Each must fit as a unit, even under a tight cap. */
export function supportSet(q: string, documents: readonly Document[], proposal: Proposal | null,
                           facts: readonly Requirement[], options: Options = {}) {
  const limit = clamp(options.maxItems, 6, 12), chars = clamp(options.maxChars, 1250, 3200);
  const docs = new Map(documents.slice(0,20).map(d => [d.id, d]));
  const asked = new Set(facts.map(f => f.label));
  const rules = scalars.filter(r => r.ask.test(q) || asked.has(r.role));
  const roles = [...new Set([...asked, ...rules.map(r => r.role)])];
  if (!roles.length) roles.push("回答");
  const wants = qualifiers(q);
  const asOf = date(options.asOf ?? q.match(/\d{4}-\d\d-\d\d/)?.[0] ?? "");
  let truncated = documents.length > 20;
  const units: Unit[] = [];
  const group = proposal?.citations ?? (proposal ? [proposal] : []);
  const invalid = !!proposal && (!group.length || group.some(s => !valid(docs.get(s.id),s)));
  function add(spans: readonly Span[], pinned: boolean, role?: string) {
    const pieces: Piece[] = [], signals: Signal[] = [];
    for (const s of spans) {
      const d = docs.get(s.id);
      if (!valid(d,s)) return;
      const labels = role ? [role] : facts.filter(f=>f.source && same(f.source,s)).map(f=>f.label);
      if (!labels.length && roles.length === 1) labels.push(roles[0]);
      if (!labels.length) for (const r of rules) if (r.cue.test(s.quote) && valueOf(r.role,s.quote)) labels.push(r.role);
      const negative = deny.test(s.quote);
      if (scoped(d.title+" "+s.quote,wants,asOf)) {
        for (const label of labels) {
          const value = valueOf(label,s.quote);
          if (pinned || value) signals.push({role:label,value,negative});
        }
      } else if (!pinned) return;
      const kind = negative ? "denial" : pinned ? "citation" : "context";
      pieces.push(piece(d,s,labels,kind));
      const adjacentSpan = adjacent(d,s);
      if (adjacentSpan && !spans.some(a=>same(a,adjacentSpan))) {
        pieces.push(piece(d,adjacentSpan,labels,"qualification"));
      }
    }
    if (pieces.length) units.push({pieces,signals,words:terms(pieces.map(s=>s.quote).join(" ")),pinned});
  }
  if (!invalid && group.length) add(group,true);

  // Only already-authorized hits are considered. Exact reviewer references are
  // preferred to rescanning. Never join sources across subjects by value alone.
  const subject = fold(q).split(/[のはがをで、,?？]/)[0].trim();
  function relevant(d: Document) {
    const title = fold(d.title);
    return title.length >= 2 && (fold(q).includes(title) ||
      (subject.length >= 2 && title.startsWith(subject+" ")) ||
      group.some(s=>s.id===d.id || fold(docs.get(s.id)?.title ?? "")===title));
  }
  const seen = new Set<string>();
  function other(s: Span, role: string) {
    const d = docs.get(s.id);
    if (!valid(d,s) || !relevant(d) || group.some(a=>a.id===s.id && s.start<a.end && a.start<s.end)) return;
    // Weight frequently attaches to a component in the same section. A
    // document-level title is insufficient to compare two distinct objects.
    if (role==="重量" && !fold(s.quote).includes(fold(d.title)) &&
        !group.some(a=>/全重/.test(a.quote)&&/全重/.test(s.quote))) return;
    const key = role+"\n"+fold(s.quote).replace(/[。.!?]$/, "");
    if (seen.has(key)) return;
    if (units.length >= 48) { truncated = true; return; }
    const n = units.length;
    add([s],false,role);
    if (units.length > n) seen.add(key);
  }
  for (const f of facts) {
    if (f.source) other(f.source,f.label);
    for (const s of f.opposing ?? []) if (s) other(s,f.label);
  }
  if (rules.length) for (const d of docs.values()) {
    if (!relevant(d)) continue;
    const head = d.body.slice(0,4096);
    if (head.length < d.body.length) truncated = true;
    for (const m of head.matchAll(/[^。！？!?\n]+[。！？!?]?/g)) {
      if (m[0].length > 320 || (m.index+m[0].length===4096 && head.length<d.body.length)) continue;
      for (const rule of rules) if (rule.cue.test(m[0]) && valueOf(rule.role,m[0])) {
        other({id:d.id,start:m.index,end:m.index+m[0].length,quote:m[0]},rule.role);
      }
    }
  }

  const signals = units.flatMap(u=>u.signals);
  const baseline = new Map<string,string>();
  for (const s of signals) if (!s.negative && s.value && !baseline.has(s.role)) baseline.set(s.role,s.value);
  function direction(s: Signal) {
    const base = baseline.get(s.role);
    if (s.negative) return !base || !s.value || base===s.value ? "against" : "unrelated";
    return !!base && !!s.value && s.value!==base ? "against" : "for";
  }
  const groups = roles.map(role=>{
    const relevant = signals.filter(s=>s.role===role).map(direction);
    const yes = relevant.includes("for"), no = relevant.includes("against");
    const state = yes ? no ? "BOTH" : "SUPPORTED" : no ? "REFUTED" : "UNKNOWN";
    return {role,state,items:[] as number[]};
  });
  const conflicts = groups.filter(g=>g.state==="BOTH" || g.state==="REFUTED").map(g=>g.role);
  for (const u of units) for (const s of u.signals) if (!u.pinned && direction(s)==="against") {
    for (const p of u.pieces) if (p.kind==="context") p.kind="alternative";
  }

  // Greedy weighted set cover with MMR. Mandatory citations are never traded
  // for more votes; both sides of a dispute outrank corroborating duplicates.
  const items: Piece[] = [], chosen: Unit[] = [];
  const covered = new Set<string>();
  let remaining = chars;
  while (units.length) {
    let best = -1, max = 0;
    for (const [i,u] of units.entries()) {
      const cost = u.pieces.reduce((n,p)=>n+p.quote.length,0);
      if (cost>remaining || items.length+u.pieces.length>limit) {
        if (u.pinned) { truncated = true; break; }
        continue;
      }
      let gain = u.pinned ? 10000 : 0;
      for (const s of u.signals) {
        const side = direction(s);
        if (side!=="unrelated" && !covered.has(s.role+":"+side)) gain+=side==="against"?6:5;
      }
      if (!gain && u.pieces.some(p=>p.kind==="qualification")) gain=1;
      const duplicate = Math.max(0,...chosen.map(v=>similarity(v.words,u.words)));
      const utility = gain - .8*duplicate - .1*cost/Math.max(chars,1);
      if (utility>max) { best=i; max=utility; }
    }
    if (best<0) break;
    const [unit] = units.splice(best,1);
    for (const s of unit.signals) covered.add(s.role+":"+direction(s));
    chosen.push(unit);
    for (const p of unit.pieces) {
      for (const g of groups) if (p.roles.includes(g.role)) g.items.push(items.length);
      items.push(p); remaining-=p.quote.length;
    }
  }
  if (signals.some(s=>direction(s)!=="unrelated" && !covered.has(s.role+":"+direction(s)))) truncated=true;
  const missing = roles.filter(role=>!covered.has(role+":for"));
  const incomplete = !!proposal && roles.some(role=>!chosen.some(u=>u.pinned && u.signals.some(s=>s.role===role)));
  const state = conflicts.length ? "CONFLICT" : invalid || incomplete || truncated || missing.length ?
    items.length ? "PARTIAL" : "UNCONFIRMED" : proposal ? "CANDIDATE" : "UNCONFIRMED";
  return {state,missing,conflicts,groups,items,truncated,invalid};
}
