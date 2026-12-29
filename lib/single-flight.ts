// D1 leases span isolates. Do not share fetches or Promises between Worker requests.
// Slots 384..639 are outside the URL and body caches. No query strings or URLs stored.
export async function claim(db:D1Database, key:string) {
  const slot=384+parseInt(key.slice(-2),16);
  const token=crypto.randomUUID(), start=Date.now(), lease="flight:"+key;
  const won=await db.prepare(
    "INSERT INTO web_cache(slot,key,expires,payload) VALUES(?,?,?,?) ON CONFLICT(slot) DO UPDATE SET key=excluded.key,expires=excluded.expires,payload=excluded.payload WHERE web_cache.expires<=? RETURNING slot"
  ).bind(slot,lease,start+18000,token,start).first();
  if (won) return {
    release:async()=>{await db.prepare("DELETE FROM web_cache WHERE slot=? AND key=? AND payload=?")
      .bind(slot,lease,token).run();}
  };
  let joined=false;
  for(let wait=150; Date.now()-start<9500;wait=Math.min(900,wait*2)){
    const current=await db.prepare("SELECT expires FROM web_cache WHERE slot=? AND key=? AND expires>?")
      .bind(slot,lease,Date.now()).first();
    if(!current)break;
    joined=true;
    await new Promise(resolve=>setTimeout(resolve,wait));
  }
  return {joined};
}
