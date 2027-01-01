// A document-local posting layer. Always revalidate a quote against the
// current owner/revision before showing it. Neither a title nor an alias is
// evidence. Unknown conditions, dates and antecedents stay unresolved.
export type Subject = { name: string; aliases: string[] };
export type SemanticClaim = {
  subject: number;
  predicate: "price" | "time" | "duration" | "quantity" | "dimension" | "date" | "location" | "instruction";
  condition: string;
  value: string;
  valid: string;
  start: number;
  end: number;
  dependsOn: number | null;
  negative: boolean;
};
export type SemanticIndex = {
  subjects: Subject[];
  claims: SemanticClaim[];
  truncated: boolean;
  recordedAt?: string;
  revision?: number;
};

// Separate from lexical and concept keys. Version this wire format when
// changing its meaning, independently of the FTS vocabulary.
const packet = "@sem:1:";
const ref = "@sem:name:";
const maxClaims = 24;
const maxSubjects = 12;
const maxAlias = 4;
const maxSentences = 96;
const canonical = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[\s・]+/gu, "");
const aliasLabel = /[（(]\s*(?:別名|別称|通称|英名|略称|旧称|alias|aka|also known as|abbreviated as)\s*[:：]?\s*["「]?([^()（）「」"\n]{2,48}?)["」]?\s*[）)]/iu;
const pronoun = /^(?:同(?:館|社|校|園|店|施設|団体)|この(?:会場|施設|建物|会社)|it\b|this (?:venue|facility|company|organization)\b)/iu;
const boundary = /(?:[。!?！？;；\n]+|\.(?=\s|$))/gu;
const restriction = /\b(?:weekdays?|weekends?|holidays?|adults?|children|students?|members?|groups?|visitors?|seniors?|families|individuals?|winter|summer)\b|平日|土日(?:祝)?|週末|祝日|休日|成人|大人|子ども|子供|小学生|中学生|高校生|学生|会員|団体|個人|家族|初回|冬季|夏季|\d{1,3}歳(?:以上|以下|未満)|[月火水木金土日]曜(?:日)?/giu;
const validity = /(?:(?:\d{4}年)?\d{1,2}月(?:\d{1,2}日)?|\d{4}年)(?:から|〜|~|～|より)(?:(?:\d{4}年)?\d{1,2}月(?:\d{1,2}日)?|\d{4}年)?(?:まで)?|(?:\d{4}年)?\d{1,2}月(?:\d{1,2}日)?(?:まで|以降)|\b(?:from|until|since|effective)\s+\d{4}-\d\d-\d\d(?:\s+(?:to|through|until)\s+\d{4}-\d\d-\d\d)?/giu;
const negative = /では(?:ありませ|な)|でき(?:ません|ない)|不可|中止|禁止|休止|無効|免除|対象外|除く|以外|\b(?:not|no longer|never|except|unless|cannot|prohibited|closed|cancelled)\b/i;
const digit = "[〇零一二三四五六七八九十百千万億0-9０-９]";
// Bound malformed numeric runs. Matching the tail of a very long number
// would also manufacture a value never stated in the source.
const number = "(?<!"+digit+")"+digit+"{1,18}(?:[,，.．][0-9０-９]{1,9}){0,5}";
const values: [SemanticClaim["predicate"], RegExp][] = [
  ["price", new RegExp("(?:[$£¥￥€]\\s*"+number+"|"+number+"\\s*(?:円|dollars?\\b|euros?\\b)|無料|free of charge)","giu")],
  ["time", new RegExp("(?:午前|午後)?"+number+"(?:[:：][0-9０-９]{2}|時(?!間)(?:"+number+"分|半)?)","gu")],
  ["duration", new RegExp(number+"\\s*(?:時間半?|週間|日間|分間?|秒|days?\\b|weeks?\\b|hours?\\b|minutes?\\b|seconds?\\b)(?:以内|以上|未満|後|前)?","giu")],
  ["quantity", new RegExp(number+"(?:人|名|点|枚|冊|足|台|個|件)(?:以上|以下|未満|まで)?","gu")],
  ["dimension", new RegExp(number+"(?:\\s*(?:by|×)\\s*"+number+")?\\s*(?:センチ(?:メートル)?|メートル|ミリ|mm\\b|cm\\b|kg\\b|metres?\\b|centimetres?\\b)","giu")],
  ["date", /\d{4}年(?:\d{1,2}月(?:\d{1,2}日)?)?|\b\d{4}-\d\d-\d\d\b/gu],
  ["location", /(?:所在地|場所|会場|窓口)(?:は|[:：])[^。、,;\n]{2,50}|\b(?:located at|located in|collect at|pick up at) [^.,;\n]{2,64}/giu],
  ["instruction", /\b(?:press|submit|bring|show|hold|choose|select|write|place|return)\b[^.!?;\n]{1,90}|[^。、\n]{1,60}(?:を押す|を選択|してください|を提示|を提出)/giu],
];

// Only unambiguous noun topics introduce a new discourse entity. A new
// paragraph, a competing subject or a second pronoun ends inheritance.
function topic(s: string) {
  const jp = /^([一-龯ァ-ヶーA-Z0-9々]{2,40})(?:では|は|が|の(?:営業時間|入館料|料金|予約|貸出|受付|利用時間))/u.exec(s);
  // A calendar, eligibility or field label modifies the subject. It must
  // never introduce an unrelated entity into a scoped price or time claim.
  if (jp && /^(?:\d{4}年|午前|午後|[月火水木金土日]曜|非?会員|一般|成人|学生|小学生|子ども|休日|夏季|冬季|個人|家族|初回)$/.test(jp[1]))return "";
  if (jp && !/(?:時刻|料金|時間|開館|入場|開場|無料|定員|会員|場所|期限|利用|貸出|予約|受付|曜日|月|日|平日|週末|団体|大人|子供|場合|金額|方法|費用|料金表|窓口|所在地|対象|会場|規定|注意|速度|寸法|数量|期間|上限|入館料|入場料|開園|締切|割引)$/.test(jp[1])) return jp[1];
  const en = /^(?:The )?([A-Z][A-Za-z0-9'-]+(?: [A-Z][A-Za-z0-9'-]+){0,4}) (?:is|has|allows?|requires?|opens?|closes?|charges?|costs?|offers?|admits?|was|will)\b/.exec(s);
  if (en && !/^(?:Admission|Access|Booking|Entry|Price|Cost|Tickets?|Visitors?|Members?|Children|Adults?|It)$/.test(en[1])) return en[1];
  return "";
}

function named(value: string) {
  const match = aliasLabel.exec(value);
  return {
    name: (match ? value.slice(0,match.index) : value).trim().slice(0,96),
    aliases: match ? [match[1].trim()] : [],
  };
}

export function semanticIndex(title: string, body: string): SemanticIndex {
  const subjects: Subject[] = [named(title)];
  const claims: SemanticClaim[] = [];
  const index = { subjects, claims, truncated:false };
  function intern(name: string, aliases: string[]){
    const key = canonical(name);
    let id = subjects.findIndex(s => canonical(s.name) === key);
    if (id < 0) {
      if (subjects.length >= maxSubjects) return -1;
      id = subjects.push({name,aliases:[]}) - 1;
    }
    const list = subjects[id].aliases;
    for (const alias of aliases) {
      if (!list.includes(alias) && canonical(alias) !== key) {
        if (list.length >= maxAlias) index.truncated = true;
        else list.push(alias);
      }
    }
    return id;
  }
  let from = 0, sentence = 0;
  let previous: { id:number; start:number } | null = null;
  function consume(to: number) {
    const raw = body.slice(from,to);
    const text = raw.trim();
    if (!text) return;
    const start = from + raw.indexOf(text), end = start + text.length;
    const antecedent = previous;
    previous = null;
    if (text.length > 512) {index.truncated = true;return;}
    const ref = pronoun.test(text);
    if (ref && !antecedent) return;
    const declared = aliasLabel.exec(text);
    const explicit = declared ? named(text).name : topic(text);
    const ambiguous = /(?:および|及び|ならびに|または|\band\b|\bor\b)/i.test(explicit) ||
      /[一-龯ァ-ヶー]{2,}と[一-龯ァ-ヶー]{2,}(?:は|が)|\b[A-Z]\w+ and [A-Z]\w+/.test(text);
    if (ambiguous) return;
    const id = ref ? antecedent!.id : explicit ? intern(explicit,declared ? [declared[1].trim()] : []) : 0;
    if (id < 0) {index.truncated = true;return;}
    if (explicit && !ref) previous = {id,start};
    const dates = text.match(validity) ?? [];
    if (dates.length > 1) return;
    const valid = dates[0] ?? "";
    // A validity interval cannot justify a value outside its clause.
    if (valid && /(?:ただし|一方|対して|\bbut\b|\bhowever\b)/i.test(text)) return;
    const conditional = /(?:^|[、,])\s*((?:if|when|unless)\s+[^,]{1,72}|[^、]{1,36}(?:の場合|のとき|の際))[,、]/i.exec(text);
    const conditions = text.match(restriction) ?? [];
    if (new Set(conditions).size > 1 && /[、,]|(?:は|では).+(?:は|では)|\b(?:but|while|and|or)\b/i.test(text)) return;
    const condition = conditional?.[1] ?? conditions.join(" ");
    // Exclude explicit validity windows and clock minutes from value scans.
    const data = text.replace(validity,"").replace(aliasLabel,"");
    const neg = negative.test(text);
    for (const [predicate, re] of values) {
      if (predicate==="duration" && /時\d+分|時[一二三四五六七八九十]+分/.test(data)) continue;
      const matches = data.match(re);
      if (!matches || matches.length !== 1) continue;
      if (predicate==="time") {
        const hm = /^(\d{1,2}):(\d\d)$/.exec(matches[0].normalize("NFKC"));
        if (hm && (+hm[1]>23 || +hm[2]>59)) continue;
      }
      if (claims.length >= maxClaims) {index.truncated=true;return;}
      claims.push({subject:id,predicate,condition,value:matches[0],valid,start,end,
        dependsOn:ref ? antecedent!.start : null,negative:neg});
    }
  }
  for (const b of body.matchAll(boundary)) {
    if (++sentence > maxSentences || claims.length >= maxClaims) {index.truncated=true;return index;}
    consume(b.index);
    if (b[0].includes("\n")) previous=null;
    from=b.index+b[0].length;
  }
  if (from<body.length) consume(body.length);
  return index;
}

// Compact source-local records use one extra term per document. Per-name
// keys support reverse lookups. Both are covered by the caller's write
// marker, delta pruning and deletion; neither enters FTS or field lengths.
export function semanticTerms(title:string,body:string) {
  const data = semanticIndex(title,body);
  const terms = new Set<string>();
  for (const entity of data.subjects) {
    for (const name of [entity.name,...entity.aliases]) {
      const key = canonical(name);
      if (key.length >= 2 && key.length <= 96) terms.add(ref + key);
    }
  }
  const rows = data.claims.map(c=>[c.subject,c.predicate,c.condition,c.value,c.valid,
    c.start,c.end,c.dependsOn,c.negative?1:0]);
  const serialized = JSON.stringify([data.subjects,rows,data.truncated]);
  // If the packet is large, retain the names and rebuild from the exact
  // revision on read instead of storing a partial/malformed packet.
  if (serialized.length <= 4096) terms.add(packet + serialized);
  return terms;
}

function restore(term:string):SemanticIndex {
  const [subjects,rows,truncated] = JSON.parse(term.slice(packet.length));
  type Row = [number,SemanticClaim["predicate"],string,string,string,number,number,number|null,number];
  const claims = rows.map(([subject,predicate,condition,value,valid,start,end,dependsOn,n]:Row)=>
    ({subject,predicate,condition,value,valid,start,end,dependsOn,negative:n===1}));
  return {subjects,claims,truncated};
}

export async function readSemantic(db:D1Database, owner:string, ids:readonly number[]) {
  const out = new Map<number,SemanticIndex>();
  const unique = [...new Set(ids)].slice(0,20);
  if (!unique.length) return out;
  const {results} = await db.prepare(
    `SELECT d.id,d.revision,d.stamp,d.title,f.term,CASE WHEN f.term IS NULL THEN d.body END AS body
     FROM docs AS d LEFT JOIN field_terms AS f
       ON f.doc=d.id AND f.owner=d.owner AND f.term GLOB '@sem:1:*'
     WHERE d.owner=? AND d.write_id IS NULL AND d.id IN (SELECT value FROM json_each(?))`
  ).bind(owner,JSON.stringify(unique)).all<{
    id:number;revision:number;stamp:string;title:string;term:string|null;body:string|null
  }>();
  for (const row of results) {
    const data = row.term ? restore(row.term) : semanticIndex(row.title,row.body!);
    out.set(row.id,{...data,recordedAt:row.stamp,revision:row.revision});
  }
  return out;
}

export async function semanticCandidates(db:D1Database, owner:string, query:string, limit=10) {
  const input = query.normalize("NFKC").slice(0,180);
  const parts = input.split(/[\s、。?？!！,;:（）()「」『』のがではをにへ]+/u).filter(Boolean);
  const keys = new Set<string>();
  function add(value:string){
    const key = canonical(value);
    if (key.length >= 2 && key.length <= 96) keys.add(ref + key);
  }
  add(input);
  for (let i=0;i<parts.length && keys.size<64;i++) {
    add(parts[i]);
    if (/^[\p{Script=Latin}0-9]/u.test(parts[i])) {
      for(let n=2;n<=4 && i+n<=parts.length;n++)add(parts.slice(i,i+n).join(" "));
    }
  }
  if (!keys.size || !Number.isSafeInteger(limit) || limit<1) return [];
  const {results} = await db.prepare(
    `SELECT f.doc FROM json_each(?) AS q
     CROSS JOIN field_terms AS f INDEXED BY term_lookup CROSS JOIN docs AS d
     WHERE f.term=q.value AND f.owner=? AND d.id=f.doc AND d.owner=f.owner AND d.write_id IS NULL
     GROUP BY f.doc ORDER BY max(length(f.term)) DESC,f.doc LIMIT ?`
  ).bind(JSON.stringify([...keys]),owner,Math.min(20,limit)).all<{doc:number}>();
  return results.map(x=>x.doc);
}
