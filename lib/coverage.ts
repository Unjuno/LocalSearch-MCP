// A cancellation hint only. A string match is neither trust nor evidence.
type Link = { source: string; title: string };
const filler = new Set("a an about for of the in and what is how to do does where official website documentation docs guide examples reference tutorial wikipedia github".split(" "));
function words(text: string) {
  const normalized=text.normalize("NFKC").toLowerCase();
  return normalized.match(/[a-z0-9]+|[一-龥々ァ-ヿー]{2,}/g) || [];
}
export function coverageGate(query:string, direct:boolean) {
  const required = words(query).filter(t=>!filler.has(t) && !/^(?:公式|公式サイト|ドキュメント)$/.test(t));
  const seen = new Set<string>();
  const covered = new Set<string>();
  return (links: Link[]) => {
    for (const link of links) {
      const url=new URL(link.source);
      if(url.protocol!=="https:")continue;
      const key=url.hostname+url.pathname.replace(/\/$/,"");
      seen.add(key);
      if (covered.size < 2 && required.length) {
        const title = new Set(words(link.title+" "+url.hostname+" "+url.pathname));
        if (required.every(t=>title.has(t))) covered.add(key);
      }
    }
    return (direct && seen.size>=3) || (covered.size>=2 && seen.size>=5);
  };
}
