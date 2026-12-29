// This is a secondary search key, never a replacement for the original.
// Split grammatical glue at content-word boundaries only. Keep kana names,
// technical identifiers, numeric conditions and unknown compounds intact.
const hasJA = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const protectedSyntax = /["“”「」『』]|\b(?:site|filetype|intitle):|:\/\//i;
const boundary =
  /(?<=[\p{Script=Han}\p{Script=Katakana}ーA-Za-z0-9%℃\s])(?:における|に関する|についての?|によると?|によって|に従って|に対する|でいう|によれば|では|とは|から|まで|および|及び|それぞれ|の|を|に|は|と|や|が|で|へ|も)(?=[\p{Script=Han}\p{Script=Katakana}A-Za-z0-9\s]|$)/gu;
export function compactJapanese(q: string) {
  if (!hasJA.test(q) || protectedSyntax.test(q)) return q;
  const text = q
    .normalize("NFKC")
    .trim()
    .replace(
      /(?:について|を)?(?:教えて|調べて|説明して|示して|探して|知りたい)(?:ください|下さい)?[。?]*$/u,
      "",
    )
    .replace(
      /(?:でしょうか|ですか|です|になりますか|ますか|とは|とは何か|とは何|って何|について)[。?]*$/u,
      "",
    )
    .replace(/それぞれ|どのくらい|どれくらい|なぜ|いくつ|[、。!?，,]/gu, " ")
    .replace(
      /(?<=[\p{Script=Han}\p{Script=Hiragana}])(?:の|とは|は|を)(?=何|いつ|どこ|どの|どれ|どんな|$)/gu,
      " ",
    )
    .replace(boundary, " ")
    .replace(
      /(?:^|\s)(?:何(?:度|年|月|日|人|回|時|分|秒|個|本|円|種類)?(?:以上|以下|未満)?|いつ|どこ|とは|の|を|で|か|に|が|と|は|から|まで|を教えて)(?=\s|$)/gu,
      " ",
    );
  const unique = [...new Set(text.trim().split(/\s+/).filter(Boolean))];
  const key = unique.join(" ");
  return key && key.length <= 180 ? key : q;
}

// Only keep a glossary expansion if the translation is complete. A place
// name can remain in the original script, but never emit half-translated
// predicates or fragmented compounds. The native route always stays available.
export function usableTranslation(variant: string) {
  return (
    !hasJA.test(variant) ||
    variant
      .split(/\s+/)
      .every(
        (s) =>
          !hasJA.test(s) ||
          /^[\p{Script=Han}\p{Script=Katakana}ー]{2,}(?:県|都|府|市|町|村|区|郡|島|山|川|港)$/u.test(
            s,
          ),
      )
  );
}
