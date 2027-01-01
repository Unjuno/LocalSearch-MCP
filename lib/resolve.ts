// Back-off for unresolved single requests. Keep the supporting passage intact:
// a quantity alone loses its unit, upper/lower bound and event.
import {concepts} from "./concepts";
type Doc = {id: number|string,title:string,body:string};
type Span = {start:number,end:number};
type Intent = {ask: RegExp, value: RegExp, relation: RegExp};

const n = "[0-9〇零一二三四五六七八九十百千万]+";
const count = "(?:[0-9]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|twenty|thirty)";
const intents: Intent[] = [
  {ask:/what size|dimensions|寸法/i,
   value:/\d+(?:\.\d+)?\s*(?:by|x|×)\s*\d+(?:\.\d+)?\s*(?:cm|mm|m|centimetres?|inches?)\b/i,
   relation:/\b(?:cut|trim|width|height|dimensions)\b|幅|高さ|裁断/i},
  {ask:/何(?:秒|分|時間|日|週|か月|ヶ月)|how long\b/i,
   value:new RegExp(n+"(?:秒|分|時間|日間|週間|か月|ヶ月)|\\b"+count+" (?:calendar |business )?(?:seconds?|minutes?|hours?|days?|weeks?|months?)\\b","i"),
   relation:/最長|以内|から|まで|以上|以下|未満|締め切|\b(?:within|up to|at most|at least|from|for|window|after|before)\b/i},
  {ask:/何(?:人|個|本|点|組|枚|足|冊|台|件|名|部)(?:まで|から|以上|以下|で)?/,
   value:new RegExp(n+"(?:人|個|本|点|組|枚|足|冊|台|件|名|部)(?:以上|以内|未満|以下|まで|から)"),
   relation:/提出|申請|利用|貸出|貸し出|予約|申し込|受付|注文|限り/},
  {ask:/何曜日|曜日|which days?\b/i,
   value:/[月火水木金土日]曜|\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days?\b/i,
   relation:/限り|だけ|のみ|開放|利用|受付|営業|\b(?:only|open|available)\b/i},
  {ask:/いつ|^when\b/i,
   value:new RegExp("(?:翌|次の|次回|来)(?:日|週|月|年|朝)|"+n+"(?:時|分|日|週間|か月)(?:後|前|から|まで)|\\b[0-9]{1,2}:[0-9]{2}\\b"),
   relation:/開始|終了|案内|受付|実施|引き渡|受け取|入場|開場|\b(?:start|open|close|begin|enter)\w*\b/i},
  {ask:/いくら|何円|how much|\b(?:charge|cost|fee)\b/i,
   value:new RegExp(n+"円|[$£€]\\d+|\\b"+count+" (?:[a-z]+ ){0,2}(?:per|each|dollars?|euros?|pounds?|yen)\\b","i"),
   relation:/料金|費用|払い|支払|\b(?:pay|cost|charge)\w*\b/i},
  {ask:/\bhow\b(?!\s+(?:long|much|many))|何を|どう|どのボタン/i,
   value:/\b(?:hold|press|click|turn|choose|drop|bring|carry|enter|show|move|wait|take|select|switch)\b|押す|押し|回す|選択|入力|記入|提出|申請/i,
   relation:/\b(?:until|once|when|if|before|after|to|for|then)\b|場合|すると|すと|したら|ため|ください/i},
  {ask:/\bwhat (?:should|must|do|can)\b|何を|どんな印/i,
   value:/\b(?:turn|take|bring|present|show|use|choose|hold|mark|switch|move)\b|[印色]を|印に/i,
   relation:/\b(?:to|for|until|on|if|at)\b|付け|つけ|縫|書き|貼り/i},
  {ask:/\bwhere\b|何処|どこ|どの駅|どの入り口|場所/i,
   value:/\b(?:at|on|in|into|under|towards?|near|beside|behind)\s+(?:the |a |an )?[a-z]+|[所駅室缶箱棚口台戸場]に|[所駅室缶箱棚口台戸場]を/i,
   relation:/\b(?:take|leave|return|write|record|place|put|collect|drop)\b|置[くい]|移動|集め|運び|使っ|持参|提出/i},
  {ask:/誰に|\bwho (?:can|will|should|do)\b/i,
   value:/[係者員]を通|[係者員]に|\b(?:manager|leader|clerk|staff|desk)\b/i,
   relation:/連絡|申請|相談|提出|依頼|問い合わせ|\b(?:contact|send|ask|consult)\b/i}
];

// Constraints are independent of topical similarity. Do not use a hit on
// "booking", for example, to justify a claim for a different service day.
const scope = [
 /\b(?:staff|employee|worker)s?\b|社員|スタッフ|職員/i,
 /\b(?:students?|pupils?)\b|学生|生徒/i,
 /\b(?:guest|visitor)s?\b|来館者|来場者/i,
 /\b(?:non[- ]?)members?\b|非会員/i,
 /\b(?:registered|registration only)\b|登録者/i,
 /\b(?:online|remote)\b|オンライン/i,
 /\b(?:express|priority|premium)\b|特急|優先/i,
 /\b(?:weekdays?|workdays?)\b|平日|月曜から金曜/i,
 /\bweekends?\b|週末|土日/i,/\bholidays?\b|祝日/i,
 /\b(?:winter|wintertime)\b|冬/i,/\bsummer\b|夏/i,
 /会員|\bmembers?\b/i,/大人|成人|\badults?\b/i,/子ども|子供|小学生|\b(?:children|kids?)\b/i,
 ...["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(day=>new RegExp("\\b"+day+"s?\\b","i"))
];
const qualifiers = [
  ...scope,
  /病気|体調|\b(?:illness|ill|sick|sickness)\b/i,/\b(?:maintenance|repair)\b|メンテナンス|修理/i,
  /\b(?:vertical|tall)\b|縦/i,/\b(?:landscape|horizontal)\b|横長/i,/\bsquare\b|正方形/i,
  /端末なし|本体|内蔵|単体|\bstandalone\b/i,

  /朝|午前|\bmornings?\b/i,/夜|夕方|午後|\b(?:evening|night|afternoon)s?\b/i,
  /団体|学校|サークル|\bgroups?\b/i,/個人|\bindividual\w*\b/i,
  /立ち見|立席|\bstanding\b/i,/指定席|着席|\bseated\b/i,
  /出前|配達|\bdeliver\w*\b/i,/店頭|\bin person\b/i,
  /電動|\belectric\b/i,/手動|\bmanual\b/i,
  /借り|貸し出|貸出|貸[ァ-ヶ一-龯]|\b(?:loan|borrow|lend|rent)\w*\b/i,
  /日なた|日光|光に当|\bsunlight\b/i,/雨|\brain\w*\b/i,
  /初めて|はじめて|初心者|\bbeginners?\b/i,/上級|\badvanced\b/i,
  /手で|手びねり|手作業|\bby hand\b/i,/練習|\bpractice\b/i,
  /屋外|野外|\boutdoor\w*\b/i,/屋内|室内|\bindoor\w*\b/i,
  /返却|返[すし]|\breturn\w*\b|bring .{0,20}back/i,
  /\b(?:before|until)\b|前に/i,/\bafter\b|後に/i,
  /\b(?:broken|snapped|damaged)\b|壊れ|破損|割れ/i,/\b(?:lost|missing)\b|紛失/i,
  /\b(?:switch(?:ing)? off|turn off|power off)\b|電源を切/i,
];
const aliases = [
 /\b(?:mounts?|backing card)\b|台紙/i,/\b(?:cut|trim)\b|裁断/i,
 /\b(?:shoes?|footwear)\b|靴/i,/\b(?:sketch|drawing)\b|スケッチ|画板/i,
 /\b(?:sound|recording|audio)\b|録音|音声|録った/i,
 /\b(?:message|send|submit)\b|送信|投稿|募集/i,
 /\b(?:visit|see)\b|見学|見に来/i,/\b(?:admission|entrance|gate|door)\b|入り口|入場|扉|木戸/i,
 /\b(?:second|another)\b|二台目|もう一つ/i,/\b(?:connect\w*|pairing)\b|接続/i,

 /\b(?:write|record|note)\b|書[けきく]|記入|記録/i,
 /\b(?:save|store|keep|preserve|retain)\b|保存|保管/i,
 /\b(?:finish|finished|complete|completed)\b|完了|終了/i,
 /\b(?:extend|extension|renew)\w*\b|期限変更|延長/i,
 /\b(?:kit|set)\b|セット|一式/i,/\b(?:visitor|guest)s?\b|来館者|来場者/i,
 /\b(?:collect|pick up)\b|引き渡|受け取|回収|集め/i,
 /\b(?:book|reserve|apply)\w*\b|申請|提出|予約|申し込/i,
 /\b(?:enter|admit|admission)\w*\b|入れ|入場|案内/i,
 /\b(?:restart|replay)\b|聴き直|再生|やり直/i,/\b(?:button|key)s?\b|ボタン|キー/i,
 /\b(?:use|available)\b|利用|使[ういっ]/i,/\b(?:lessons?|class|classes)\b|教室|レッスン|クラス/i,
 /\b(?:switch|set|turn|select)\b|切り替|設定|選択/i
];

const fold=(s:string)=>s.normalize("NFKC").toLowerCase();
const content=(s:string)=>fold(s).match(/[a-z]{3,}|[一-龯]{2,}|[ァ-ヶー]{3,}/g)??[];
const weak=/^(?:what|where|which|would|should|could|will|with|without|when|does|how|for|the|you|and|from|any|that|this|then|can|use|get|must|into|have|about|after|before|just|only|who|there|場合|以上|以内|何分|何秒|何時|時間|場所|曜日|何人|番号|必要|方法)$/;
const unsafe=/\b(?:not|never|instead|except|unless|obsolete|formerly|draft|changed|cancelled|prohibited|cannot|denied)\b|中止します|ではなく|以外|除く|対象外|禁止|廃止|変更前|できません|未定/iu;

function identity(q:string,d:Doc) {
 const names=q.match(/\b[A-Z][a-z]{3,}\b/g)??[];
 const header=d.title+" "+d.body.slice(0,120);
 for(const name of names){
   if(!weak.test(fold(name)) && !qualifiers.some(r=>r.test(name)) &&
      d.title.split(/[^a-zA-Z]/).includes(name))return name;
 }
 const first=q.match(/^[一-龯ァ-ヶー]{2,}/)?.[0]??"";
 for(let n=first.length;n>=2;n--)if(header.includes(first.slice(0,n)))return first.slice(0,n);
 return "";
}

function sentences(body:string){
 const spans:Span[]=[];
 for(const m of body.matchAll(/[^.!?。！？\n]+[.!?。！？]/g)){
   if(spans.length===48)break;
   const trim=m[0].trimStart();
   spans.push({start:m.index+m[0].length-trim.length,end:m.index+m[0].length});
 }
 return spans;
}

// Resolve an omitted argument only across two adjacent sentences in the same
// paragraph. Compare all documents under the same subject before delivering.
export function resolve(q:string,docs:Doc[],top?:Doc){
 if(!top||/\d|[０-９]|例外|以外|除く|限り|\b(?:unless|except|or|and|not|only)\b/i.test(q))return null;
 const asks=intents.filter(x=>x.ask.test(q));
 if(asks.length!==1)return null;
 const subject=identity(q,top);
 if(!subject)return null;
 const request=q.replace(subject,"");
 const titleCase=request.match(/\b[A-Z][a-z]{3,}\b/g)?.filter(w=>!weak.test(fold(w))&&!qualifiers.some(r=>r.test(w))&&!/^(?:This|Tell|With|From|After|Before|Please|Help|When|Under|Into|What|Which|Where|Does|Have)$/.test(w))??[];
 const keys=new Set(content(request).filter(k=>!weak.test(k)));
 const needs=qualifiers.filter(r=>r.test(request));
 const roles=aliases.filter(r=>r.test(request));
 const meaning=[...concepts(request).keys()];
 const intent=asks[0];
 // Keep the counted unit and the bound from the question when present.
 const unit=request.match(/何(秒|分|時間|週|か月|ヶ月|人|個|本|点|組|枚|足|冊|台|件|名|部)/)?.[1];
 const bound=unit&&request.includes(unit+"まで")?/以内|まで|以下|最長|上限/:unit&&request.includes(unit+"から")?/以上|から|最低/:null;
 const durationUnit=unit?new RegExp(n+unit):null;
 const found=[];
 for (const d of docs){
   if(identity(q,d)!==subject)continue;
   const title=d.title.replace(subject,"");
   const body=d.body;
   const spans=sentences(body);
   for(const [i,current] of spans.entries()){
     const sentence=body.slice(current.start,current.end);
     if(!intent.value.test(sentence)||!intent.relation.test(sentence)||/[?？;；]/.test(sentence))continue;
     if(durationUnit&&!durationUnit.test(sentence)||bound&&!bound.test(sentence))continue;
     if(/(?:only lasts|temporary)\b/i.test(sentence))continue;
     for(const start of [current.start,spans[i-1]?.start]){
       if(start===undefined)continue;
       const quote=body.slice(start,current.end);
       if(quote.length>280||/[\r\n?？]/.test(quote))continue;
       const context=title+" "+quote;
       if(!needs.every(r=>r.test(context)))continue;
       if(scope.some(r=>r.test(context)&&!r.test(request)))continue;
       if(titleCase.some(w=>!context.includes(w)))continue;
       if(start!==current.start&&!/^(?:to |the |it |this |they |on |for |after |before |その|翌|引き渡|受け取|この)/i.test(sentence))continue;
       if(start!==current.start&&intent.value.test(body.slice(start,current.start)))continue;
       if(/\b(?:until|before)\b.*\boff\b/i.test(sentence)&&/\bwithout\b/i.test(q)&&!/\bbefore\b/i.test(sentence))continue;
       const normalized=fold(context);
       const shared=[...keys].filter(k=>normalized.includes(k));
       const facts=concepts(context);
       const overlap=meaning.filter(k=>facts.has(k));
       const actions=roles.filter(r=>r.test(context));
       const lexical=shared.length+overlap.length;
       if(lexical+actions.length<2&&!(needs.length>=2&&actions.length&&durationUnit))continue;
       if(!lexical&&actions.length<2&&!(needs.length>=2&&actions.length&&durationUnit))continue;
       if(!needs.length&&lexical<2&&!(actions.length>=2&&roles.length===actions.length))continue;
       if(!needs.length&&!actions.length)continue;
       if(!shared.length&&/\b(?:college|children|adults|members|visitor|guest|student)s?\b/i.test(q)&&actions.length<2)continue;
       if(unsafe.test(context)||/\b(?:obsolete|draft|withdrawn|except|unless)\b|例外|廃止|変更前|ただし|除く|対象外/i.test(body))return null;
       const previous=spans[i-1];
       const boundStart=start===current.start&&previous&&/^(?:to |for |when ).{0,28}\bit\b/i.test(sentence)
         ? previous.start:start;
       const boundQuote=body.slice(boundStart,current.end);
       if(boundQuote.length>320||/[\n\r?？]/.test(boundQuote)||unsafe.test(boundQuote))return null;
       found.push({id:d.id,start:boundStart,end:current.end,quote:boundQuote,answer:boundQuote});
       break;
     }
   }
 }
 return found.length===1&&found[0].id===top.id?found[0]:null;
}
