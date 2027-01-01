import {recover,relationRequest} from "./recover";
import {planFacts,chooseRoute,needsIndex} from "./session-plan";
import {supportSet} from "./support";
import {resolve} from "./resolve";
import type {SemanticIndex} from "./semantic-index";
import {matchClaim,gapQuery} from "./claim";
import {typedSentence} from "./typed";
import {controller,verifyGroup,referenceGap} from "./session-contract";
import {reviewer} from "./session-fields";
import {align,propose} from "./requirements";
// Bounded read-only session. Unresolved and conflicting claims are never certified.
type Doc={id:string|number,title:string,body:string};
const fold=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[\s・]/g,"");
const slots:[RegExp,RegExp,string][]=[
 [/生まれ|出生|誕生|born/i,/\d{3,4}年(?:\d+月\d+日)?/,"生年月日"],
 [/何年|いつ|何月|何日/,/\d{3,4}年(?:\d+月\d+日)?/,"年"],
 [/何時|what time/i,/\d+:\d\d|[\d一二三四五六七八九十]+時(?:半|\d+分)?/,"時刻"],
 [/いくら|料金|何円|how much/i,/[\d,]+円|[$£]\d+/,"料金"],
 [/どこ|場所|where/i,/[一-龯]{2,8}(?:駅|市|県|区|室|席)|\b(?:at|on|in|under) the [a-z -]+/i,"所在地"]
];
const axes=[
 [/\bresin\b/i,/\bfilament\b/i],[/\blap\b/i,/\bfloor\b/i],
 [/本番|公演/,/練習|リハーサル/],[/望遠鏡|telescope/i,/双眼鏡|binocular/i],
 [/\b(?:prints?|paper)\b/i,/\bceramics?\b/i],[/\b(?:postcards?|cards?)\b/i,/\benvelopes?\b/i],
 [/\b(?:too big|oversiz\w*|hangs over)\b/i,/outage|blank/i],
 [/\b(?:last show|final performance|late)\b/i,/matinee|afternoon/i],
 [/\b(?:still on|lengths? left)\b/i,/\bbare\b|completely empty/i]
];
export async function session<T extends Doc>(q:string,lookup:(q:string,route:string)=>Promise<T[]>,
 getIndex?:(docs:T[])=>Promise<Map<string|number,SemanticIndex>>){
 const name=q.match(/\b[A-Z][a-z]{3,}\b/g)?.find(n=>!/^(What|Where|Which|When|Does|Have|After|Before|Should|This|From|That)$/.test(n))??q.match(/^[一-龯ァ-ヶー]{2,}/)?.[0]??"";
 const subject=q.split(/は|の|が|を|で/)[0].trim();
 const birth=slots[0][0].test(q)&&/いつ|何年|何月|何日|when/i.test(q);
 const active=slots.filter(([r],i)=>r.test(q)&&(i!==0||birth)&&(i!==1||!birth));
 const wanted=axes.map(a=>a.findIndex(r=>r.test(q)));
 const {pool,trace,routes,read,fill}=controller(lookup);
 let first:T[]=[];
 const inspect=(d:T)=>{
  const text=d.title+" "+d.body;
  const identity=!!name&&fold(text).includes(fold(name).slice(0,/[一-龯]/.test(name)?2:undefined));
  const title=fold(d.title).replace(/\(.+?\)$/,"");
  const grams=new Set(Array.from({length:Math.max(0,title.length-1)},(_,i)=>title.slice(i,i+2)));
  const question=fold(q);
  const lead=fold(d.body.split(/[（(]/)[0]);
  const alias=birth&&title.length>=5&&(lead.length>=5&&question.includes(lead)||
   [...grams].filter(g=>question.includes(g)).length>=Math.max(3,grams.size*.45));
  const exact=!!title&&(question.includes(title)||alias);
  const matches=(r:RegExp)=>r.test(text);
  const positive=wanted.some((w,i)=>w>=0&&matches(axes[i][w]));
  const negative=wanted.some((w,i)=>w>=0&&matches(axes[i][1-w])&&!matches(axes[i][w]));
  const facts=active.map(([,r,label])=>{
   const m=label==="所在地"&&/出身/.test(q)?/[一-龯ァ-ヶー]{2,18}(?:出身|生まれ)/.exec(d.body):r.exec(d.body);
   if(!m)return null;
   if(label==="所在地"&&/出身/.test(q)&&(!exact||m.index>300||/父|母|両親|祖父|祖母/.test(d.body.slice(Math.max(0,d.body.lastIndexOf("。",m.index)+1),m.index))))return null;
   if(birth&&(!exact||m.index>230||!/(?:生まれ|出生|誕生|年.{0,15}[-–〜~])/u.test(d.body.slice(0,280))))return null;
   return {label,value:m[0],start:m.index,end:m.index+m[0].length,id:d.id};
  });
  return {d,identity,exact,positive,negative,facts};
 };
 let status="unresolved",missing:string[]=[],conflicts:string[]=[],evidence:NonNullable<ReturnType<typeof inspect>["facts"][number]>[]=[];
 let ranked:T[]=[];
 const inspected=new Map<Doc["id"],ReturnType<typeof inspect>>();
 for(let step=0;step<3;step++){
  const focus=birth?subject:name||subject;
  const query=(step===0?q:step===1?focus:[focus,...(missing.length?missing:conflicts),...q.match(/[一-龯]{2,}|[a-z]{5,}/gi)??[]].slice(0,6).join(" ")).trim().slice(0,step?30:180);
  if(!query||trace.includes(query))continue;
  const batch=await read(query,["raw","subject","requirements"][step]);if(!step)first=batch;
  for(const d of batch)if(!inspected.has(d.id))inspected.set(d.id,inspect(d));
  const rows=[...inspected.values()];
  ranked=rows.map(x=>x.d);
  const eligible=rows.filter(x=>!x.negative&&(x.exact||x.identity));
  const choices=eligible.filter(x=>x.positive);
  const leader=rows[0];
  const profiles=eligible.filter(x=>birth&&x.exact&&x.facts[0]&&/年\d+月\d+日/.test(x.facts[0].value)&&
    /[（(][^。]{0,225}\d{3,4}年\d+月\d+日\s*[-–〜~]/.test(x.d.body.slice(0,260)));
  const bios=eligible.filter(x=>birth&&x.exact&&x.facts[0]&&/年\d+月\d+日/.test(x.facts[0].value)&&fold(x.d.body).startsWith(fold(x.d.title).split("(")[0]));
  const uniqueTitle=eligible.filter(x=>name.length>=5&&x.d.title.includes(name));
  const alternative=profiles.length===1&&(!leader?.facts[0]||leader.facts[0].value===profiles[0].facts[0]?.value)?profiles[0]:bios.length===1&&!leader?.facts[0]?bios[0]:
   !leader?.identity&&uniqueTitle.length===1&&/^[A-Z]/.test(name)&&/[一-龯]/.test(uniqueTitle[0].d.title)?uniqueTitle[0]:undefined;
  if(alternative){
   ranked=ranked.filter(d=>d.id!==alternative.d.id);ranked.unshift(alternative.d);
  }
  else if(leader?.negative&&choices.length===1&&choices[0].identity){
   ranked=ranked.filter(d=>d.id!==choices[0].d.id);ranked.unshift(choices[0].d);
  }
  evidence=eligible.flatMap(x=>x.facts.filter(f=>f!==null));
  missing=active.map(a=>a[2]).filter(label=>!evidence.some(e=>e.label===label));
  conflicts=active.map(a=>a[2]).filter(label=>new Set(evidence.filter(e=>e.label===label).map(e=>fold(e.value))).size>1);
  if(!active.length){
   const match=choices.length===1?choices[0]:null;
   if(match&&match.identity&&match.d.body.length){
    const value=match.d.body.slice(0,190);
    evidence.push({label:"条件一致の抜粋",value,start:0,end:value.length,id:match.d.id});
   }
   missing.push("回答値の確認");
  }
  if(wanted.some(w=>w>=0)&&!choices.length)missing.push("条件");
  status=conflicts.length?"conflict":missing.length?"unresolved":"candidate";
  // Only combine explicit independent fields, never two conflicting versions.
  if(status==="candidate"&&active.length===2&&active.some(a=>a[2]==="料金")&&active.some(a=>a[2]==="時刻")&&subject.length>=2){
   const selected=new Set<T["id"]>();
   for(const [, ,label] of active){
    const source=eligible.find(x=>fold(x.d.title).includes(fold(subject))&&x.facts.some(f=>f?.label===label));
    if(source)selected.add(source.d.id);
   }
   if(active.every(([, ,label])=>evidence.some(f=>selected.has(f.id)&&f.label===label))){
    ranked.sort((a,b)=>Number(selected.has(b.id))-Number(selected.has(a.id)));
    break;
   }
  }
  if(status==="candidate"&&active.every(([, ,label])=>evidence.some(e=>e.id===ranked[0]?.id&&e.label===label)))break;
  if(status==="candidate")status="unresolved";
 }
 const top=ranked.slice(0,10),before=top.map(x=>x.id);
 const promotion=align(q,top);
 if(promotion&&status==="candidate")status="unresolved";
 const accepts=(p:ReturnType<typeof propose>)=>{
  if(!p)return null;
  if(/一種類|種類のみ|だけですか|違い|何歳/.test(q))return null;
  if(/誰|だれ|何者/.test(q)&&!/(?:によって|が.{0,14}(?:発見|設立|創立)|監督|父は|脚本|建築家)/.test(p.quote))return null;
  if(/発祥.*どこ|どこ.*発祥/.test(q)&&!/(?:で発祥|発祥地は)/.test(p.quote))return null;
  if(/大学|学歴/.test(q)&&/出身/.test(q)&&!/大学/.test(p.quote))return null;
  return p;
 };
 const identityMatches=(d:Doc,p:{quote:string})=>{
  // Require an identity anchor for explicit possessive attributes. A
  // shared predicate or suffix alone cannot identify the requested entity.
  const owner=q.match(/^(.{2,90}?)の(?:出身|公用語|父親|母親|生年月日|出生地|所在地|創立年|設立年|本社|首都|面積|人口)/u)?.[1];
  if(owner){
   const key=fold(owner),title=fold(d.title).replace(/\(.+?\)$/,"");
   if(key.length>=2&&!title.includes(key)&&!fold(p.quote).includes(key)&&
      !(title.length>=3&&key.includes(title)))return false;
  }
  if(/出身(?:高校|高等学校)/.test(q)&&!/高校|高等学校/.test(p.quote))return false;
  return true;
 };
 const scoped=(d?:Doc)=>{
  if(!d)return null;
  if(/創業者|創始者|設立者/.test(q)){
   const company=fold(q.split(/の創業者|の創始者|の設立者/)[0]);
   if(company.length<2)return null;
   for(const m of d.body.matchAll(/[^。！？\n]+/g)){
    if(m[0].length>320||!fold(m[0]).includes(company)||/ではな|と誤|説も/.test(m[0]))continue;
    if(!/の(?:創業者|創始者|設立者)(?:で|、|は)|創始者[ァ-ヶー一-龯]{2,}/.test(m[0]))continue;
    if(!fold(m[0]).startsWith(fold(d.title))&&!fold(q).includes(fold(d.title)))continue;
    return {id:d.id,start:m.index,end:m.index+m[0].length,quote:m[0],answer:m[0]};
   }
   return null;
  }
  const p=accepts(propose(q,d));if(!p)return null;
  if(/完成/.test(q)&&!/完成|竣工/.test(p.quote))return null;
  if(/何から|反対運動|何を|どのような/.test(q))return null;
  if(/全長|本社/.test(q)&&!fold(q).includes(fold(d.title))&&!fold(p.quote).includes(fold(subject)))return null;
  return p;
 };
 const original=scoped(top[0]);
 const collect=reviewer(q);
 let review=collect([...pool.values()]);
 const ref=referenceGap(q,[...pool.values()]);
 if(ref){
  await read([ref,subject].join(" ").trim().slice(0,180),"reference");
  review=collect([...pool.values()]);
 }
 // Use a remaining slot to seek counterevidence for a joint answer.
 if(review.facts.length>1&&review.proposal&&trace.length<5){
  await read(review.queries[1].trim().slice(0,180),"countercheck");
  review=collect([...pool.values()]);
 }
 if(!original&&review.facts.length&&!(status==="candidate"&&review.proposal)&&!(status==="conflict"&&active.some(a=>a[2]==="料金"))){
  for(let pass=0;pass<2&&trace.length<5;pass++){
   if(trace.length>=4&&relationRequest(q))break;
   if(!pass&&review.proposal)continue;
   const query=review.queries[pass].trim().slice(0,180);
   if(!query||trace.includes(query))continue;
   await read(query,pass?"countercheck":"missing");
   review=collect([...pool.values()]);
  }
 }
 const contradictory=review.facts.filter(f=>f.conflict).map(f=>f.label);
 if(contradictory.length){conflicts=[...new Set([...conflicts,...contradictory])];status="conflict"}
 // Loose date matches from the retrieval layer are not event-level contradictions.
 const dated=/いつ|何年|何月|何日/.test(q);
 const alternatives=[...pool.values()].filter(d=>!birth||fold(d.body).startsWith(fold(d.title))).filter(d=>d.title.length>=2&&fold(q).includes(fold(d.title))).map(d=>scoped(d)).filter(x=>x!==null);
 const disagreement=dated&&new Set([...alternatives,...original?[original]:[]].map(a=>a.answer)).size>1;
 if(disagreement){status="conflict";conflicts.push("事象の日付")}
 const blocked=disagreement||contradictory.length>0||status==="conflict"&&!dated;
 const fallback=alternatives.length===1&&!/創業者|設立者|創始者|発見者|発祥|大学|学歴|誰|何人/.test(q)?alternatives[0]:null;
 const multi=review.facts.length>1;
 let proposal=blocked?null:multi?review.proposal:original??accepts(review.proposal)??fallback;
 if(!proposal&&!blocked&&!multi&&!conflicts.length)proposal=typedSentence(q,[...pool.values()],top[0]);
 // Supplementary evidence may veto an answer, but never displaces retrieval results.
 const deliveredRanking=fill(top);
 if(!proposal&&!blocked&&!multi&&!conflicts.length&&status!=="conflict"){
  const extra=trace.length<5?gapQuery(q,top[0]):"";
  if(extra){
   await read(extra,"missing-context");
   review=collect([...pool.values()]);
  }
  if(!review.facts.some(f=>f.conflict))proposal=matchClaim(q,[...pool.values()],top[0]);
  else {
   conflicts=review.facts.filter(f=>f.conflict).map(f=>f.label);
   status="conflict";
  }
 }
 const orderedDocs=()=>[...top,...[...pool.values()].filter(d=>!top.includes(d))];
 const acquire=async()=>{
  const docs=orderedDocs();
  return planFacts(q,docs,getIndex?await getIndex(docs):new Map());
 };
 let joint:Awaited<ReturnType<typeof acquire>>|undefined;
 if(needsIndex(q,orderedDocs())&&(!proposal||/と|[0-9]{4}年|\band\b/i.test(q))){
  joint=await acquire();
  if(!proposal&&trace.length<5&&joint.route&&pool.size<=10){
   const route=chooseRoute(joint,trace,joint.missing.map(k=>(subject+" "+k).slice(0,180)));
   if(route){
    await read(route,"indexed-gap");
    joint=await acquire();
    review=collect([...pool.values()]);
   }
  }
  if(joint.candidate){
   // A narrower scope may disambiguate a broad lexical conflict. Do not
   // erase an independent source, negative, or version disagreement.
   const supplied=proposal&&"citations" in proposal&&Array.isArray(proposal.citations)?proposal.citations.length:proposal?1:0;
   if(!disagreement&&supplied<joint.roles.length&&conflicts.every(k=>joint!.roles.includes(k))){
    proposal=joint.candidate;
    conflicts=[];
   }
  }else if(joint.roles.length>1&&joint.missing.length){
   proposal=null;
   missing.push(...joint.missing);
  }else if(joint.conflicts.length&&!proposal){
   conflicts=[...new Set([...conflicts,...joint.conflicts])];
   status="conflict";
  }
 }
 const scopedGroup=!!joint?.candidate&&proposal===joint.candidate;
 if(!proposal&&!blocked&&!multi&&!conflicts.length&&status!=="conflict"&&!joint?.roles.length)
  proposal=resolve(q,[...pool.values()],top[0]);
 if(proposal){
  const source=pool.get(proposal.id);
  if(!source||!identityMatches(source,proposal)){
   proposal=null;
   missing.push("対象と属性の一致");
  }
 }
 if(!proposal&&!blocked&&!multi&&!conflicts.length&&status!=="conflict"&&!joint?.roles.length){
  const recovered=await recover(q,pool,read,trace);
  if(recovered?.conflict){conflicts.push(recovered.conflict);status="conflict"}
  if(recovered?.proposal){
   review=collect([...pool.values()]);
   const veto=review.facts.filter(f=>f.conflict);
   if(veto.length){conflicts.push(...veto.map(f=>f.label));status="conflict"}
   else proposal=recovered.proposal;
  }
 }
 const verified=scopedGroup?{...review,facts:[]}:review;
 let {gaps}=verifyGroup(q,pool,verified,proposal);
 if(ref&&referenceGap(q,[...pool.values()]))gaps.push({role:ref,reason:"SOURCE_MISSING"});
 if(gaps.some(g=>g.reason==="CONDITION_UNKNOWN"||g.reason==="SOURCE_MISSING"||g.reason==="VERSION_INVALID"||g.reason==="SUPPORT_INCOMPLETE")||
    (multi&&gaps.length)){
    proposal=null;
    missing.push(...gaps.map(g=>g.role));
 }
 if(!proposal&&review.missing.length)missing=[...new Set([...missing,...review.missing])];
 if(!proposal&&status==="candidate")status="unresolved";
 if(proposal){
  status="candidate";missing=[];conflicts=[];
  // A separate exact proposal can satisfy a single untyped lexical hint.
  gaps=gaps.filter(g=>g.reason!=="VALUE_MISSING");
 }
 for(const role of conflicts)if(!gaps.some(g=>g.role===role))gaps.push({role,reason:"CONFLICT"});
 for(const role of missing)if(!gaps.some(g=>g.role===role))gaps.push({role,reason:"CONTEXT_MISSING"});
 if(!proposal&&!gaps.length)gaps.push({role:"回答候補",reason:status==="conflict"?"CONFLICT":"NO_VERIFIED_PROPOSAL"});
 const support=supportSet(q,[...pool.values()],proposal,scopedGroup?joint!.roles.map(label=>({label})):review.facts);
 if(support.invalid||scopedGroup&&support.conflicts.length){
  for(const role of support.conflicts){
   if(!conflicts.includes(role))conflicts.push(role);
   if(!gaps.some(g=>g.reason==="CONFLICT"&&g.role===role))gaps.push({role,reason:"CONFLICT"});
  }
  if(support.invalid)gaps.push({role:"引用",reason:"VERSION_INVALID"});
  status=conflicts.length?"conflict":"unresolved";
  proposal=null;
 }
 return {support,routes,gaps,facts:verified.facts,promotion,proposal,before,ranked:deliveredRanking,first,trace,status,missing,conflicts,evidence};
}
