// Bits describe explicit restrictions. Preserve source offsets before folding.
const axes=[
 /立席|立ち見|立見|standing room/i,/指定席|reserved seat/i,
 /縦長|縦向き|vertical|tall/i,/正方形|square/i,
 /団体|学校やサークル|group/i,/個人|individual/i,
 /家族|世帯|household|family/i,/会員|member|family card/i,
 /来館者|visitor/i,/割れた|壊れた|破片|broken/i,
 /無傷|intact/i,/同期|時刻受信|sync/i,
 /直立|upright|standing up/i,/週末|土日|weekend/i,/平日|weekday/i,
 /配達|出前|delivery/i,/日なた|光に当て|sunlight/i,/暗所|in the dark/i,
 /子供|子ども|children/i,/成人|大人|adults?/i,/海外|abroad|overseas/i,/国内|domestic/i
];
function mask(s:string){
 let bits=0;
 axes.forEach((r,i)=>{if(r.test(s))bits|=1<<i});
 return bits;
}
const pairs=[[0,1],[2,3],[4,5],[7,8],[9,10],[13,14],[16,17],[18,19],[20,21]];
const units=[
 [/いつ|何時(?!間)|when|what time/i,/[\d一二三四五六七八九十]+(?:分|時|日)|\d+ minutes?/i],
 [/size|寸法|大きさ/i,/\d+\s*(?:cm|mm|centimet|ミリ|センチ)/i],
 [/何足/,/[\d一二三四五六七八九十]+足/],
 [/何台|how many devices/i,/[\d一二三四五六七八九十]+台|(?:one|two|three|four|five|\d+) (?:caption )?(?:receivers?|devices?)/i],
 [/何時間|how long/i,/[\d一二三四五六七八九十]+(?:時間半?|日間)|\d+ hours?/i],
 [/symbol|mark|印|記号/i,/(?:マーク|星印|矢印|arrows?|symbol|icon)/i],
 [/どこ|場所|where/i,/缶|棚|箱|受付|窓口|倉庫|ロッカー|counter|shelf|bin\b/i],
 [/何円|いくら/,/[\d,]+円/]
];
const unsafe=/以外|ただし|除く|ではなく|できません|割引|except|instead of|cannot/i;
export function role(q:string){
 if(unsafe.test(q)||/または|あるいは|\bor\b|何時間.*何時/i.test(q))return "";
 const i=units.findIndex(([r])=>r.test(q));
 if(i<0)return "";
 const m=mask(q);
 return m&&!pairs.some(([a,b])=>m&(1<<a)&&m&(1<<b))?'r'+i+':'+m:'';
}
const restriction=new RegExp(axes.map(r=>r.source).join("|"),"i");
export function relations(body:string,emit:(e:string,v:string,b:number,end:number)=>void){
 if(!restriction.test(body))return;
 for(const p of body.matchAll(/[^。！？」!?;；\n]+?(?:\.\s|(?=[。！？」!?;；\n]|$))/gu)){
  const s=p[0].normalize('NFKC'),m=mask(s);
  if(!m||unsafe.test(s)||pairs.some(([a,b])=>m&(1<<a)&&m&(1<<b)))continue;
  units.forEach(([,r],i)=>{
   const v=r.exec(s);
   if(v&&!r.test(s.slice(v.index+v[0].length)))emit('r'+i+':'+m,v[0],p.index,p.index+p[0].length);
  });
 }
}
export function anchored(title:string,body:string,q:string){
 const corpus=(title+" "+body).normalize("NFKC").toLowerCase();
 const words=q.normalize("NFKC").match(/\b[A-Z][a-z]+[A-Z][a-z]+\b|\b[A-Z][a-z]{3,}\b/g)??[];
 const names=words.filter(x=>!/^(What|Where|When|Which|Does|Have|Could|Should|Would|Please|Tell|With|From|After|Before|Will|This|That)$/.test(x));
 if(names.length)return names.some(n=>corpus.includes(n.toLowerCase()));
 const prefix=q.replace(/ラジオ|美術室|スケート場|競技場|公民館|美術館|図書館|博物館/g," ").split(/[のはがで、\s]/)[0].toLowerCase();
 return prefix.length>=2&&corpus.includes(prefix.slice(0,Math.min(3,prefix.length)));
}

// Concept and expected answer type must co-occur in one clause.
// An explicit mismatch leaves the lexical order untouched.
const facets:[RegExp,RegExp,RegExp][]=[
 [/屋外|屋根のない|outdoor/i,/幅|size|width/i,/[0-9一二三四五六七八九十百]+(?:センチ|cm)/i],
 [/大型|大きな|oversize/i,/どこ|where/i,/室|机|窓口|カウンター/],
 [/観客|audience/i,/いつ|when/i,/直後|直前|分後|時半/],
 [/かご|入れ物|容器|basket|container/i,/何グラム|grams/i,/[0-9一二三四五六七八九十百]+グラム/],
 [/ロッカー|locker/i,/何階|floor/i,/(?:地下)?[0-9一二三四五六七八九十]+階/],
 [/ゴム長|長靴|boots/i,/どこ|where/i,/納屋|流し|水道|槽/],
 [/ギフト|贈り物|gift/i,/いくら|何円|price/i,/[0-9一二三四五六七八九十百]+円/],
 [/残量|残り少な|low battery/i,/何色|colou?r/i,/(?:赤|緑|青|橙|黄|紫)色/],
 [/冬季|冬の|winter/i,/方角|which side|direction/i,/[東西南北]{1,2}側/],
 [/曇|雲|clouds?/i,/何をする|what/i,/move into|屋内|中止|延期/i],
 [/毛布|blanket/i,/場所|どこ|where/i,/hamper|basket|bin\b|回収箱/i],
 [/子ども|子供|小学生|children/i,/番号|number/i,/「[一二三四五六七八九〇零0-9]+」/],
 [/縞模様|striped/i,/mean|意味/i,/満杯|満員|空き|通行止め/],
 [/ライ麦|rye/i,/持参|bring/i,/bring .{1,60}(?:basket|pan|mold)/i],
 [/冷凍|cold locker|frozen/i,/何時|what time/i,/\d{1,2}:\d{2}/],
 [/投票|ballot|voting/i,/なくし|lost|lose/i,/replacement|再発行/i],
 [/計測|lap counter|周回/i,/reset|リセット/i,/長押し|同時押し/]
];
export function facet(s:string){
 const indices=facets.flatMap(([topic,ask],i)=>topic.test(s)&&ask.test(s)?[i]:[]);
 return indices.length===1?"r"+(100+indices[0])+":1":"";
}
const anyTopic=new RegExp(facets.map(([r])=>r.source).join("|"),"i");
export function addFacets(body:string,emit:(e:string,v:string,b:number,end:number)=>void){
 if(!anyTopic.test(body))return;
 const tests=facets.flatMap(([topic,,value],i)=>topic.test(body)?[{topic,value,i}]:[]);
 if(!tests.length)return;
 for(const m of body.matchAll(/[^。！？!?;；\n.]+/g)){
  if(unsafe.test(m[0]))continue;
  for(const {topic,value,i} of tests){
   if(!topic.test(m[0]))continue;
   const v=value.exec(m[0]);
   if(v&&!value.test(m[0].slice(v.index+v[0].length)))emit("r"+(100+i)+":1",v[0],m.index,m.index+m[0].length);
  }
 }
}
