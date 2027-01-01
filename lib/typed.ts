// A short source sentence, never a generated answer. Require a named entity,
// an action, a value type and independent contextual agreement.
type Doc={id:string|number,title:string,body:string};
const days=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(day=>new RegExp("\\b"+day+"s?\\b","i"));
const concepts=[
 /\b(?:households?|famil(?:y|ies))\b|家族|世帯/i,
 /\b(?:teams?|pairs?|joint|two|both)\b|二人|共同/i,
 /\b(?:portrait|vertical)\b|縦/i,/\b(?:horizontal|landscape)\b|横長/i,
 /\b(?:cold|frozen|freezer|refrigerated)\b|冷凍|冷蔵/i,
 /\b(?:mounts?|backing card)\b|台紙/i,
 /\b(?:single-seat|small)\b|小型/i,
 ...days,
 /\b(?:lockers?)\b|ロッカー/i,/\b(?:caption|subtitle)s?\b|字幕/i,
 /\b(?:photographs?|photos?|pictures?|images?)\b|写真/i,
 /\bbooths?\b/i,/\brooms?\b|個室/i,/\b(?:cut|trim)\b|裁断/i,
 /\b(?:book|reserve|reservation)\b|予約/i,
 /\b(?:unlock|open)s?\b|開く|開錠/i,
 /\b(?:send|submit|enter)\b|応募/i,/\b(?:borrow|check out|rent)\b|借り/i
];
const forms=[
 [/what size|dimensions|寸法/i,/\b\d+(?:\.\d+)?\s*(?:by|x|×)\s*\d+(?:\.\d+)?\s*(?:cm|mm|inches|centimetres?)\b/i,/\b(?:cut|trim)\b/i],
 [/how many|何台|何枚/i,/\b(?:up to|at most|no more than) (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i,/\b(?:send|submit|check out|borrow|rent)\b/i],
 [/what time|何時/i,/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/,/\b(?:open|unlock)s?\b/i],
 [/how far in advance|何日前/i,/\bat least [a-z0-9-]+ (?:hours?|days?|weeks?) (?:ahead|in advance)\b/i,/\b(?:book|reserve)\b/i]
];
export function typedSentence(q:string,docs:Doc[],top?:Doc){
 if(!top||/\b(?:except|not|unless|instead|without|and|or|holidays?|students?|children|weekdays?|weekends?|members?|winter|summer|after|before)\b|除く|以外|ではない|小学生|子供|子ども|会員|限定|祝日|平日|土日|[月火水木金土日]曜|[0-9０-９]/i.test(q))return null;
 const formsWanted=forms.filter(([ask])=>ask.test(q));
 if(formsWanted.length!==1)return null;
 const [,value,action]=formsWanted[0];
 const entities=q.match(/\b[A-Z][a-z]{3,}\b/g)?.filter(w=>! /^(How|What|Which|Where|When|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/.test(w))??[];
 const anchor=entities.length===1&&top.title.split(/[^A-Za-z]+/).includes(entities[0])?entities[0]:"";
 if(!anchor||!action.test(top.body))return null;
 const keys=concepts.filter(re=>re.test(q));
 if(keys.length<3)return null;
 const matches=[];
 for(const d of docs){
  if(!d.title.split(/[^A-Za-z]+/).includes(anchor))continue;
  for(const m of d.body.matchAll(/[^!?\n.]+(?:\.\d+[^!?\n.]*)*[.!?]?/g)){
   const quote=m[0].trim();
   if(!action.test(quote)||!keys.every(k=>k.test(quote)))continue;
   if(/\b(?:incorrect|invalid|withdrawn|replaced|cannot|never|but|however|except|unless)\b/i.test(d.body))return null;
   if(!value.test(quote))continue;
   if(days.some(k=>k.test(quote)&&!k.test(q)))return null;
   if((quote.match(new RegExp(value.source,value.flags+"g"))??[]).length!==1)return null;
   if(quote.length>260||!/[.!?]$/.test(quote)||quote.endsWith("?")||quote.includes(";"))continue;
   if(/\b(?:only on|holiday|children|members|students|formerly|old|obsolete|draft|except|not|unless|instead|without|formerly|previously|cancelled|expired|no longer)\b/i.test(d.title+" "+d.body))return null;
   const start=m.index+m[0].indexOf(quote);
   matches.push({id:d.id,start,end:start+quote.length,quote,answer:quote});
  }
 }
 return matches.length===1&&matches[0].id===top.id?matches[0]:null;
}
