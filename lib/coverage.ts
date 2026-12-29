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
  let covered = false;
  return (links: Link[]) => {
    for (const link of links) {
      const url=new URL(link.source);
      if(url.protocol!=="https:")continue;
      seen.add(url.hostname+url.pathname.replace(/\/$/,""));
      if (!covered && required.length) {
        const title = new Set(words(link.title+" "+url.hostname+" "+url.pathname));
        covered = required.every(t=>title.has(t));
      }
    }
    return (direct && seen.size>=3) || (covered && seen.size>=5);
  };
}
