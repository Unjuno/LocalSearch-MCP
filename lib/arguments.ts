import {operation} from "./operation";
// Reuse predicate classes for different argument types. Only assert a
// typed argument within the predicate's clause, retaining original offsets.
export const predicates=[
 /\b(?:reserve|reservation|book|booking)\b|予約|取り置き|締切/i,
 /\b(?:submit|enter|entry|send|post)\b|応募|投稿|送信/i,
 /\b(?:enter|open|admi(?:t|ssion)|allow|access)\b|入場|入館|開場/i,
 /\b(?:type|enter|write|record|put)\b|入力|記入|書[いくけ]|記載/i,
 /\b(?:pay|pays|charge|cost|fee)\b|費用|料金|払[うい]/i,
 /\b(?:set|turn|adjust|press|tap)\b|操作|押[すし]|回[すし]/i,
 /\b(?:bring|show|present|give)\b|提示|持参/i,
 /\b(?:collect|pick up|pickup|receive)\b|受取|受け取|引き渡/i,
 /\b(?:lend|borrow|loan)\b|貸[すし]|借り/i,
 /\b(?:store|keep|leave|hold)\b|保管|預か/i,
 /\b(?:found(?:ed)?|establish(?:ed)?)\b|創立|設立|創業|創設/i,
 /\b(?:publish(?:ed)?|release[ds]?)\b|発売|刊行|出版|発表/i,
 /\b(?:author|write|wrote|written)\b|作者|執筆|著者|書いた/i,
];
const args=[
 [/how far in advance|how long|何日前|いつから/i,/\b(?:\w+-)?\w+ (?:calendar )?(?:hours?|weeks?|days?)\b|[一二三四五六七八九十百\d]+(?:時間|日後|週間)/i],
 [/何時|what time|when|いつ/i,/\d+:\d\d|[一二三四五六七八九十\d]+時(?!間)|\b(?:before|after|during) (?:the )?[^,.]{1,40}/i],
 [/how many|何件|何枚/i,/\b(?:up to|at most|limit of|maximum of) [\w-]+|[一二三四五六七八九十\d]+(?:件|枚)/i],
 [/where|どこ/i,/\b(?:on|in|at|into) the [a-z -]{3,40}|[一-龯]{2,8}(?:で|へ|に)/i],
 [/what|何を|どう/i,/\b(?:enter|type|bring|show|give|write) (?:a |the )?[\w-]+|\bto the [\w-]+|[一-龯ァ-ヶー]{2,10}を/i],
 [/how much|charge|いくら|何円/i,/\b[\w-]+ (?:tokens?|dollars?|pounds?)|[\d,]+円/i],
 [/何年|何月|何日|いつ/i,/\d{3,4}年/],
 [/誰|だれ|who/i,/[一-龯]{2,8}(?:が|により|によって)/],
];
const relevant=new RegExp(predicates.map(r=>r.source).join("|"),"i");
const unsafe=/できない|予定|中止|以外|ではなく|禁止|\b(?:not|except|cannot|never)\b/i;
export function argumentQuery(q:string){
 if(unsafe.test(q)||!relevant.test(q))return "";
 const ps=predicates.flatMap((p,i)=>p.test(q)?[i]:[]);
 const a=args.findIndex(([ask])=>ask.test(q));
 if(ps.length!==1||a<0||operation(q)||/^where\b/i.test(q)||a===7&&ps[0]!==12)return "";
 return "r"+(1000+ps[0])+":"+a;
}
export function argumentsIn(body:string,emit:(e:string,v:string,b:number,end:number)=>void){
 if(!relevant.test(body))return;
 for(const m of body.matchAll(/[^。！？!?;；\n]+?(?:\.\s|(?=[。！？!?;；\n]|$))/gu)){
  const s=m[0];if(unsafe.test(s))continue;
  predicates.forEach((p,i)=>{
   const verb=p.exec(s);if(!verb)return;
   args.forEach(([,r],j)=>{
    const value=r.exec(s);
    if(value&&Math.abs(value.index-verb.index)<72&&!r.test(s.slice(value.index+value[0].length)))
     emit("r"+(1000+i)+":"+j,value[0],m.index,m.index+s.length);
   });
  });
 }
}
