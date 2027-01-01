type Doc={id:string|number,title:string,body:string};
const norm=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[\s「」『』・]/g,"");
type Need={label:string,match:RegExp,value?:RegExp};
const fields:[RegExp,string,RegExp,RegExp?][]=[
 [/何秒|how many seconds/i,"秒数",/秒|seconds?/i,/\d+(?:\.\d+)?\s*(?:秒|seconds?)/i],
 [/何色|どの色|what colou?r/i,"色",/色|点灯|ランプ|lights?/i,/(?:赤|青|緑|黄|白|黒|橙|紫|灰|桃|水)色|(?:red|blue|green|yellow|white|black)\b/i],
 [/料金|何円|いくら|how much/i,"料金",/料|円|費用/,/[\d,]+円/],
 [/何時|what time/i,"時刻",/開館|開始|営業時間|時刻/,/\d+:\d\d|\d+時(?:半|\d+分)?/],
 [/首都|県庁所在地|州都|capital city/i,"行政中心",/首都|県庁所在地|州都|capital city/i],
 [/開園|閉園/,"開閉園",/開園|閉園/],
 [/何歳/,"年齢",/歳/,/\d+歳/],
 [/体重|重さ|重量|weight/i,"重量",/全重|重量|体重|重さ|weight/i,/[\d.]+\s*(?:kg|キログラム|グラム)/],
 [/人口|population/i,"人口",/人口|population/i,/[\d,.]+(?:万|億)?人|[\d,]+ inhabitants/],
 [/身長|height/i,"身長",/身長|height/i,/[\d.]+\s*(?:センチ|cm|メートル)/],

 [/デビュー曲|処女作/,"初作品",/「[^」]+」でデビュー|デビュー曲|処女作/],
 [/発祥.*どこ|どこ.*発祥/,"発祥地",/(?:[一-龯ァ-ヶー]{2,}で発祥|発祥地は)/],
 [/通貨/,"通貨",/通貨|貨幣単位/],
 [/妻|夫は|配偶者/,"配偶者",/妻は|夫は|配偶者|結婚|婚姻/],
 [/本拠地|本社|本部/,"所在地",/本拠地|本社|本部/],
 [/面積/,"面積",/面積/,/[\d,.]+\s*(?:km²|平方|ha)/],
 [/創始者|創業者|設立者/,"創業者",/創業者|設立者|創始者|が.{0,15}(?:設立|創業)(?:した|し、)/],
 [/作者|書いた作家/,"著者",/による|著者|が書いた|の小説/],
 [/死んだ|死去|没年/,"死亡",/死去|死亡|没|逝去|日\s*[-–〜~]/],
 [/所属した大学|大学.*出身|学歴/,"学歴",/大学.{0,25}(卒業|中退|修了|進学|入学)/],
 [/出身|出生地/,"出身",/出身|生まれ/],
 [/どこにある|どこの国|どこに位置/,"位置",/にある|所在|位置|に本拠|に属/],
 [/(?<!こ)とは(何|なん|どんな)/,"定義",/とは[、,]?|は、/]
];
export function decompose(q:string){
 const needs:Need[]=fields.filter(([r])=>r.test(q)).map(([,label,match,value])=>({label,match,value}));
 if(needs.length>1&&needs.some(n=>n.label==="位置"))needs.splice(needs.findIndex(n=>n.label==="位置"),1);
 const subject=q.split(/の|は|が|を|で|には/)[0].trim();
 const date=/いつ|何年|何月|何日|創設年|創立年/.test(q);
 const keys=q.match(/[一-龯]{2,}|[ァ-ヶー]{3,}|[a-z]{4,}/gi)?.filter(k=>!norm(subject).includes(norm(k))&&!/^(何年|何月|誰|何日)$/.test(k))??[];
 if(!needs.length&&keys.length){
  const key=keys.at(-1)!;
  needs.push({label:key,match:new RegExp(key,"i")});
 }
 if(date)for(const need of needs)need.value=/\d{3,4}年/;
 return {subject,needs,date,keys};
}
// C3: only extract new document/role pairs. Reconcile conflicts over the
// whole session, including sources arriving in later passes.
export function reviewer(q:string){
 type Span={
  id:Doc["id"],start:number,end:number,quote:string,token:string|undefined,title:string
 };
 const extracted=new Map<Doc,Map<string,Span[]>>();
 const {subject,needs,date,keys}=decompose(q);
 return (docs:Doc[])=>{
 const facts=needs.map(({label,match,value})=>{
  const hits:Span[]=[];
  const seen=new Set<string>();
  for(const d of docs){
   const title=norm(d.title).replace(/\(.*?\)$/,"");
   if(title.length<2||!(norm(q).includes(title)||subject.length>=2&&(d.title===subject||d.title.startsWith(subject+" "))&&/料金|時刻|秒数|^色$/.test(label)))continue;
   let cache=extracted.get(d);
   if(!cache){cache=new Map();extracted.set(d,cache)}
   let spans=cache.get(label);
   if(!spans){
   spans=[];
   for(const m of d.body.matchAll(/[^。！？\n]+/g)){
    const quote=m[0];
    if(quote.length>330||!match.test(quote)||/予定|見送り|ではなく|中止|\?|料金変更前/.test(quote))continue;
    if(/^(秒数|色)$/.test(label)&&/旧版|ではない|ではありません|禁止|取り消し|取消|廃止|未定/.test(quote))continue;
    if(label==="重量"&&/増大|装着時|着剣時|積載時|付属品/.test(quote))continue;
    if(label==="年齢"&&!keys.some(k=>k!=="何歳"&&quote.includes(k)))continue;
    if(label==="開閉園"&&!quote.includes(q.includes("閉園")?"閉園":"開園"))continue;
    if(label==="定義"&&(m.index!==0||!norm(quote).startsWith(title)))continue;
    if(label==="出身"&&/父|母|祖/.test(quote))continue;
    if(label==="時刻"&&/閉館/.test(quote)&&!quote.includes("開館"))continue;
    if(date&&/設立|創業|創立|開通/.test(label)&&!norm(quote).includes(title)&&m.index>0)continue;
    if(date&&label!=="死亡"&&quote.match(/\d{3,4}年/g)?.length!==1)continue;
    if(value&&Array.from(quote.matchAll(new RegExp(value.source,value.ignoreCase?"gi":"g"))).length!==1&&label!=="死亡")continue;
    const token=value?.exec(quote)?.[0];
    if(value&&!token)continue;
    if(/料金|時刻/.test(label)&&/旧|廃止|以前|までの料金/.test(quote))continue;
    spans.push({id:d.id,start:m.index,end:m.index+quote.length,quote,token,title:d.title});
   }
   cache.set(label,spans);
   }
   for(const span of spans){
    const key=norm(span.quote);
    if(!seen.has(key)){seen.add(key);hits.push(span)}
   }
  }
  const conflict=new Set(hits.map(h=>h.token).filter(Boolean)).size>1;
  return {label,conflict,opposing:conflict?[hits[0],hits.find(h=>h.token!==hits[0].token)!]:undefined,count:hits.length,source:conflict?null:hits[0]??null};
 });
 const missing=facts.filter(f=>!f.source).map(f=>f.label);
 const citations=facts.flatMap(f=>f.source?[f.source]:[]);
 const canJoin=facts.every(f=>/^(料金|時刻)$/.test(f.label))||
   facts.every(f=>/^(秒数|色)$/.test(f.label))&&facts.every(f=>f.source&&norm(q).includes(norm(f.source.title)));
 const ambiguous=facts.some(f=>f.count>1&&(!f.source?.token||!canJoin));
 const openQuestion=/ある[？?]|いる[？?]|した[？?]|ますか|でしょうか|必要|現在|最大|最初|初めて|違い|軽減|創始者|設立者|創業者|作者|発祥|どこの国/.test(q);
 const direct=canJoin||facts.every(f=>/^(人口|身長|重量|初作品|発祥地|開閉園|年齢)$/.test(f.label))||(!openQuestion&&facts.every(f=>/^(特徴|処女作|配偶者|定義|行政中心|通貨|面積|位置|死亡|学歴|出身|所在地|建築|設立|創立|創設|開業|開通)$/.test(f.label)));
 const binding=facts.every(f=>f.label!=="所在地"||!f.source||norm(f.source.quote).includes(norm(f.source.title)));
 const ready=direct&&binding&&citations.length>0&&!missing.length&&!ambiguous&&(canJoin||facts.length===1);
 const proposal=ready?{...citations[0],answer:citations.map(c=>c.quote).join("。"),citations}:null;
 const terms=missing.length?missing:keys.length?keys:facts.map(f=>f.label);
 return {facts,missing,proposal,queries:[subject+" "+terms.join(" "),subject+" "+terms.join(" ")+" 例外 変更 否定"]};
 };
}
export function collect(q:string,docs:Doc[]){return reviewer(q)(docs)}
