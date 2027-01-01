// Store a normalized purpose, action and observable result, retaining source offsets.
const purposes=[
 /export|save|preserve|keep|retain|保存|残す|維持/i,
 /prove|proof|confirm|verify|tell if|証明|確認/i,
 /return|bring back|返却|返す/i,
 /聴き直|やり直|reset|restart|再生|やり直|リセット|初期化/i,
 /receive|collect|pick up|受け取/i,
 /apply|申請|提出|submit/i,
 /extend|renew|期限変更|延長/i,
 /recover|lost|missing|lose|紛失|忘れ/i,
 /fail|unable|読み取れない|故障|失敗/i,
];
const act=/\b(?:hold|press|tap|select|choose|turn|show|bring|enter|type|send|write|take|wait|drop|use|click)\b|押す|押し|選択|入力|提示|持参|提出|返却|申請|依頼|連絡|申し込/i;
const cause=/\b(?:to|for|if|when|once|after|before|until|so that)\b|場合|ため|通して|には|すると|したら|とき|まで/i;
const outcome=/\b(?:until|so that|to get|for your|will|then|after|before|to the|into the)\b|押すと|すると|したら|になります|できます|ください/i;
function purpose(s:string){return purposes.flatMap((r,i)=>r.test(s)?[i]:[])}
export function operation(q:string){
 if(/^where\b/i.test(q))return null;
 if(!/\b(?:how|what|which|can|where)\b|どう|どの|何を|どこ|誰に/i.test(q))return null;
 const p=purpose(q);
 if(p.length!==1)return null;
 return {kind:"op"+p[0],verb:"",c:0};
}
export function extractOperation(s:string,emit:(e:string,v:string,p:string,c:string)=>void){
 for(const clause of s.split(/(?<=[.])\s+/))extractClause(clause,emit);
}
function extractClause(s:string,emit:(e:string,v:string,p:string,c:string)=>void){
 if(!cause.test(s)||/cannot|do not|禁止|できません|中止/i.test(s))return;
 const a=act.exec(s);
 if(!a)return;
 const goal=purpose(s);
 if(!goal.length)return;
 const tail=s.slice(a.index+a[0].length);
 const result=outcome.exec(tail);
 if(!result&&!/^to\s|^if\s/i.test(s.trim()))return;
 if(/(?:only lasts|temporary|while you)/i.test(s))return;
 const value=(result?tail.slice(result.index):tail).trim().slice(0,96);
 if(!value)return;
 for(const g of goal)if(g!==1||/prove|proof|verify/i.test(s))emit("#op"+g,value,a[0],"0");
}
