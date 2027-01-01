// One explicit alias edge at most. Retrieval hints never certify a value.
type Doc={id:string|number,title:string,body:string};
type Span={id:Doc["id"],start:number,end:number,quote:string};
const key=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/\s/g,"");
const title=(d:Doc)=>key(d.title).replace(/\([^()]+\)$/,"");
const weak=/旧版|廃止|予定|未定|誤り|撤回|諸説|可能性|だろう|とされ|ではな|なかった|していない|希望|断念|辞退|仮に|検討|せず|せぬ|取り消/;
function* spans(d:Doc){
 for(const m of d.body.matchAll(/[^。！？\n]+/gu)){
  if(m[0].length>320)continue;
  yield {id:d.id,start:m.index,end:m.index+m[0].length,quote:m[0]};
 }
}
export const relationRequest=(q:string)=>key(q).match(/^([^、。？?]{2,60})の(出身高校|出身高等学校|出身大学|公用語|首都|本社所在地|創立年|設立年)(?:は|って)?(?:何|なん|どこ|いつ|どちら)?(?:ですか|でしたか|か)?[?]?$/u);
export async function recover(q:string,docs:Map<Doc["id"],Doc>,read:(q:string,r:string)=>Promise<unknown>,trace:string[]){
 const request=relationRequest(q);
 if(!request)return;
 const [,owner,role]=request;
 const school=role.startsWith("出身"),college=role==="出身大学";
 const hint=school?(college?"大学":"高校")+" 入学":role;
 function scan(){
  const names=new Map<string,Span|null>([[owner,null]]);
  const hits=new Map<string,{answer:string,citations:Span[],span:Span}>();
  for(const d of docs.values()){
   if(title(d)!==owner||weak.test(d.title))continue;
   for(const s of spans(d)){
    const t=key(s.quote);
    if(!t.startsWith(owner))continue;
    const alias=t.slice(owner.length).match(/^\((?:別名|通称)[:、]?([一-龯ァ-ヶーa-z0-9]{2,40})\)$/)?.[1]
     ??t.slice(owner.length).match(/^の(?:別名|通称)は([一-龯ァ-ヶーa-z0-9]{2,40})(?:である|です)?$/)?.[1];
    if(alias&&alias!==owner&&!weak.test(t))names.set(alias,s);
   }
  }
  for(const d of docs.values()){
   const name=title(d),bridge=names.get(name);
   if(bridge===undefined||weak.test(d.title))continue;
   for(const span of spans(d)){
    const t=key(span.quote).replace(/\[\d+\]/g,"");
    if(weak.test(t))continue;
    const tail=t.startsWith(name)?t.slice(name.length):"";
    let value="";
    if(school){
     const m=t.match(/([一-龯ァ-ヶー]{2,40}(?:高等学校|高校|学院|大学))(?:に(?:入学|進学)|を卒業)(?:する|した|しました)?$/u);
     if(!m||college!==m[1].endsWith("大学"))continue;
     const prefix=t.slice(0,m.index);
     if(prefix&&prefix!==name+"は"&&prefix!==name+"が"&&
       !(/高校|高等学校/.test(prefix)&&!/(?:は|が)[^、]*(?:入学|進学)|(?:弟|兄|妹|姉|父|母|友人|息子|娘)(?:は|が)/.test(prefix)))continue;
     if(m[1].endsWith("学院")&&!/高校|高等学校/.test(prefix))continue;
     value=m[1];
    }else{
     const direct=tail.startsWith("の"+role+"は")?tail.slice(role.length+2):t.startsWith(role+"は")?t.slice(role.length+1):"";
     if(role==="公用語")value=tail.match(/^(?:は|が)([ァ-ヶー一-龯]{1,25}語)を公用語に(?:した|指定した|定めた|、.+とした)$/)?.[1]??direct.match(/^([ァ-ヶー一-龯]{1,25}語)(?:である|です|だった)?$/)?.[1]??"";
     else if(role.endsWith("年"))value=direct.match(/^(\d{3,4}年)(?:である|です)?$/)?.[1]??"";
     else value=direct.match(/^([一-龯ァ-ヶー]{2,35})(?:である|です)?$/)?.[1]??"";
    }
    if(value&&span.quote.includes(value)&&(!hits.has(value)||!bridge))hits.set(value,{answer:value,span,citations:bridge?[bridge,span]:[span]});
   }
  }
  // An explicit denial of the same value prevents a positive-only merge.
  const value=hits.size===1?[...hits.keys()][0]:"";
  const denied=value && [...docs.values()].some(d=>names.has(title(d)) &&
    [...spans(d)].some(s=>key(s.quote).includes(value)&&/ではない|誤り|否定|取り消|撤回|しなかった|していない/.test(s.quote)));
  return {hits,names,denied};
 }
 let state=scan();
 // A page can add ten documents. Overflow would discard the entire rerank.
 for(let i=0;i<2&&docs.size<=10&&!state.hits.size&&trace.length<5;i++){
  const names=[...state.names.keys()];
  if(names.length>2)return;
  const query=names.at(-1)+" "+(i&&state.names.size===1?role:hint);
  if(trace.includes(query))continue;
  await read(query,"relation");
  state=scan();
 }
 if(state.denied||state.names.size>2||state.hits.size>1)return {conflict:role};
 const hit=[...state.hits.values()][0];
 if(hit)return {proposal:{...hit.span,answer:hit.answer,citations:hit.citations}};
}
