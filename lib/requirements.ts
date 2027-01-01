type Item={id:number|string,title:string,body:string};
const rules:[RegExp,RegExp][]=[
 [/出身|生誕地|出生地/,/(?:出身|生まれ|誕生|生れ|生を受け)/],
 [/本社|本部/,/本社|本部/],
 [/死者|死亡者/,/\d+人(?:が|の)?(?:死亡|死去)|死者.{0,6}\d+人/],
 [/長さ|全長|何キロ|大きさ/,/[\d,.]+\s*(?:km|mm|m\b|キロ|メートル|マイル)/i],
 [/監督/,/監督[：:・はを]/],[/脚本/,/脚本[：:・はを]/],
 [/父親/,/父(?:親|は|の|：)/],[/専攻|専門/,/専攻|専門/],
 [/著者.*何名/,/著者.{0,6}\d+人/],
 [/どこ.*大学|大学.*出身/,/大学.{0,24}(?:卒業|入学|進学)/],
 [/公用語/,/公用語/],[/方言/,/方言|弁（/],
 [/創業|設立|創立|結成|発足/,/創業|設立|創立|結成|発足/],
 [/開業|開通|開設/,/開業|開通|開設/],
 [/完成|建設/,/完成|建設|竣工/],[/発見/,/発見/],[/成立/,/成立|締結|調印/],
 [/発祥|起源/,/発祥|起源|始まり|誕生/],[/結婚/,/結婚|婚姻/]
];
const pairs:[RegExp,RegExp,RegExp][]=[
 [/忘れ|紛失/,/忘れ|紛失|拾得/,/除き|除く|対象外/],
 [/端末なし|without/i,/本体|内蔵|単体/,/アプリ|端末の/],
 [/\bresin\b/i,/resin/i,/filament/i],
 [/\bpostcard/i,/heavy cards|postcard/i,/envelopes/i],
 [/本番/,/公演|当日/,/練習/],
 [/\btoo big\b/i,/oversize|hangs over/i,/outage|blank/i],
 [/\bprints\b/i,/paper|prints/i,/ceramics/i],
 [/\bmailed\b/i,/郵送|封筒|envelope/i,/recycl/i]
];
const norm=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[\s・「」『』]/g,"");
export function align<T extends Item>(q:string,items:T[]){
 if(!items.length)return null;
 const title=norm(items[0].title),ask=norm(q);
 const name=q.match(/\b[A-Z][a-z]{3,}\b/g)?.find(n=>!/^(What|Which|Where|When|After|Does|Should|From|This|Have)$/.test(n))||q.match(/^[一-龯ァ-ヶー]{2}/)?.[0];
 const rule=rules.find(([r])=>r.test(q));
 const pair=pairs.find(([r])=>r.test(q));
 function support(d:T){
  if(pair&&name&&norm(d.title+d.body).includes(norm(name))&&!pair[2].test(d.title)){
   const m=pair[1].exec(d.body)||pair[1].exec(d.title);
   if(m&&!pair[2].test(d.body.slice(0,60)))return m[0];
  }
  if(!rule||title.length<2||norm(d.title)!==title||!ask.includes(title))return "";
  for(const clause of d.body.split(/[。！？\n]/)){
   if(/予定|見送り|中止|ではなく/.test(clause)||!rule[1].test(clause))continue;
   // A reference to an event is not evidence for its agent.
   if(/誰|だれ|何者/.test(q)&&!/(?:が|によって|により).{0,20}(?:発見|発明|創立|設立|建設|執筆|制作)|(?:監督|作者|脚本|父親|創業者|発見者)[は：:・]/.test(clause))continue;
   if(/いつ|何年|何月|何日/.test(q)&&!/[0-9]{3,4}年/.test(clause))continue;
   if(/出身/.test(q)&&/父|母|両親/.test(clause))continue;
   return clause.slice(0,160);
  }
  return "";
 }
 const matches=items.map((d,i)=>({i,why:support(d)})).filter(x=>x.why);
 if(matches.length!==1||matches[0].i===0)return null;
 const {i,why}=matches[0];
 if(pair&&!pair[2].test(items[0].title+items[0].body))return null;
 items.unshift(...items.splice(i,1));
 return {id:items[0].id,why};
}

// Extractive proposal only. A date must be attached to the requested event.
export function propose(q:string,d?:Item){
 if(!d||/大学.*出身|どこ.*大学|設立者|創業者|発見者|創始者|いますか|いたか|ですか.*それとも/.test(q))return null;
 const rule=rules.find(([r])=>r.test(q));
 const birth=/いつ|何年|何月|何日/.test(q)&&/生まれ|誕生|出生/.test(q);
 const year=/いつ|何年|何月|何日/.test(q);
 for(const part of d.body.matchAll(/[^。！？\n]+/g)){
  const s=part[0];
  if(/中止|予定|ではなく|かつて監督|前作の監督/.test(s))continue;
  if(birth){
   if(part.index!==0||!/(生まれ|出生|誕生|日\s*[-–〜~])/.test(s))continue;
  }else if(!rule||!rule[1].test(s))continue;
  const m=year?s.match(/\d{3,4}年(?:[（(](?:明治|大正|昭和|平成|令和)(?:元|\d+)年[）)])?(?:\d+月(?:\d+日)?)?/):s.match(rule![1]);
  if(!m)continue;
  if(!birth&&year&&s.match(/\d{3,4}年/g)?.length!==1)continue;
  const start=part.index;
  if(s.length>400)continue;
  return {id:d.id,start,end:start+s.length,quote:s,answer:year?m[0].replace(/[（(][^）)]+[）)]/,""):s};
 }
 return null;
}
