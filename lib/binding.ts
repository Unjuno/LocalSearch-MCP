import {operation,extractOperation} from "./operation";
import {normalize} from "./lexical";
// One schema for query slots and asserted results. Target is the owning document title.
const types:[string,RegExp,RegExp][]=[
 ["birth",/生まれ|誕生|生年月日|出生|born/i,/\d{3,4}年(?:\d+月\d+日)?/],
 ["place",/どこ|何県|何市|所在地|located/i,/[一-龯]{2,6}(?:都|道|府|県|市|郡|区|町|村)/],
 ["date",/何年|いつ|何月|何日|when/i,/\d{3,4}年(?!間|続|前|後|にわた|ぶり)/],
 ["colour",/何色|colou?r/i,/赤色|緑色|橙色|青色|黄色|紫色|\b(?:red|green|orange|blue|yellow|purple)\b/i],
 ["where",/どこ|場所|where/i,/[^。、]{1,12}(?:脇|横|棚|前|裏|階|室|台|箱|槽|側)(?:に|で|へ|の)|\b(?:in|at|on|into|under) the [a-z -]{3,30}/i],
 ["duration",/いつ|何週間|how long/i,/[〇一二三四五六七八九十百\d]+(?:週間|日後|分前)|\d+ (?:weeks|days)/i],
 ["clock",/何時|what time|when/i,/[一二三四五六七八九十\d]+時(?:半|\d+分)?|\d+:\d+/i],
];
const verbs=/設立|開業|結成|設置|発売|誕生|開始|創業|創立|廃止|開通|就任|発表|公開|開設|完成|建設|開校|発足|改称|終了|閉鎖|死亡|移転|設計|開館|創設|発見|制定|採用|放送|発行|開発|創刊|合併|開幕|開店|受賞|入団|卒業|結婚|開園|亡くな|生まれ/g;
const scopes=[/午前|朝|morning/i,/午後|afternoon/i,/夜|夕方|evening|night/i,/平日|weekday/i,/週末|土日|weekend/i,/初回|first/i,/以前|before/i,/以降|after/i];
function conditions(s:string){return scopes.reduce((m,r,i)=>r.test(s)?m|(1<<i):m,0)}
export function request(q:string){
 const op=operation(q); if(op)return op;
 if(/^when\b/i.test(q)&&!/year/i.test(q))return {kind:"clock",verb:"",c:conditions(q)};
 const x=types.find(([k,r])=>r.test(q)&&(k!=="birth"||/いつ|何年|何月|何日|when/i.test(q)));
 if(x?.[0]==="place"||x?.[0]==="colour")return null;
 if(x?.[0]==="where"&&!/^where\b/i.test(q))return null;
 if(!x||/比較|以外|除く|ではなく/.test(q))return null;
 const v=q.match(verbs)??[];
 if(x[0]==="date"&&v.length!==1)return null;
 return {kind:x[0],verb:v[0]??"",c:conditions(q)};
}
export function bindResults(s:string,emit:(k:string,v:string,p:string,c:string)=>void){
 const plain=s.includes("<")?s.replace(/<[^>]{1,512}>/g,""):s;
 if(/予定|見送り|ではなく|中止|except/i.test(plain))return;
 extractOperation(plain,emit);
 for(const [kind,,r] of types){
  if(kind==="place"||kind==="colour"||(kind==="clock"&&!plain.includes(":")))continue;
  if(kind==="where"&&!/(?:に|で|へ|の| the )/i.test(plain))continue;
  const m=r.exec(plain);
  if(!m)continue;
  const start=m.index;
  const v=plain.match(verbs)?.[0]??"";
  if(kind==="date"&&(!v||/設立|開業|結成|設置|発売|誕生|開始|創業|創立|廃止|開通|開設|発足|終了|閉鎖|死亡|開館|創設|開校|開園/.test(v)||Math.abs(plain.indexOf(v)-start)>32||r.test(plain.slice(start+m[0].length))))continue;
  if(kind==="birth"&&!/生まれ|出生|誕生|生年月日/.test(plain)&&!((start<65||plain.slice(0,start).includes("("))&&/年.*[-–〜~]/.test(plain)))continue;
  if(kind==="place"||kind==="colour"||(kind==="clock"&&!plain.includes(":")))continue;
  emit("#"+kind,m[0],v,String(conditions(plain)));
 }
}
export function identity(q:string,title:string,body:string){
 const target=normalize(title).replace(/\s*\(.+?\)$/,"");
 if(target.length>=2&&(normalize(q).includes(target)||(/[一-龯]/.test(target)&&normalize(q).replace(/\s/g,"").includes(target.replace(/\s/g,"")))))return 2;
 const names=q.match(/\b[A-Z][a-z]{3,}\b/g)?.filter(t=>!/^(What|Which|Where|When|From|This|Should|Does|After|Before)$/.test(t))??[];
 const jp=q.match(/^[一-龯ァ-ヶー]{2,}/)?.[0];
 const src=normalize(title+" "+body);
 return names.some(n=>src.includes(normalize(n)))||(jp&&src.includes(jp.slice(0,2)))?1:0;
}
