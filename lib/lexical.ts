// The index stores pre-tokenized text. The original is kept separately for citation.
export const jp = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々]/u;
const words =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々]+|[\p{Script=Latin}\p{N}]+|[\p{L}]/gu;
export function normalize(s: string) {
  return s.normalize("NFKC").toLowerCase();
}
export function tokens(s: string, query = false) {
  return foldedTokens(normalize(s),query);
}
export function foldedTokens(s:string,query=false){
  const out: string[] = [];
  for (const part of s.match(words) ?? []) {
    if (!jp.test(part)) {
      out.push(part);
      continue;
    }
    const chars = Array.from(part);
    if (!query || chars.length === 1) for (const c of chars) out.push(c);
    for (let i = 0; i + 1 < chars.length; i++) out.push(chars[i] + chars[i + 1]);
  }
  return out;
}
