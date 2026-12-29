import { Input } from "./core";
export type Sections = {
  headings: string[];
  tables: string[][][];
  code: string[];
  math: string[];
  links: string[];
  pdf_pages?: number;
};
export function emptySections(): Sections {
  return { headings: [], tables: [], code: [], math: [], links: [] };
}
export function decode(s: string) {
  return s.replace(
    /&(?:amp|lt|gt|quot|apos|nbsp|#(?:x[\da-f]+|\d+));/gi,
    (v) => {
      const code = v.startsWith("&#")
        ? parseInt(v.slice(v[2] === "x" ? 3 : 2, -1), v[2] === "x" ? 16 : 10)
        : 0;
      if (code && code <= 0x10ffff) return String.fromCodePoint(code);
      return (
        (
          {
            "&amp;": "&",
            "&lt;": "<",
            "&gt;": ">",
            "&nbsp;": " ",
            "&quot;": '"',
            "&apos;": "'",
          } as Record<string, string>
        )[v] ?? v
      );
    },
  );
}
const clean = (s: string) =>
  decode(s.replace(/<[^>]{1,2048}>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
export function parseHtml(html: string, url: URL, sections: Sections) {
  const safe = html.replace(
    /<(script|style|noscript|svg|template|form|nav|aside|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi,
    " ",
  );
  const title = clean(
    safe.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "",
  ).slice(0, 260);
  const main =
    safe.match(/<(main|article)\b[^>]*>([\s\S]*?)<\/\1>/i)?.[2] ||
    safe.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ||
    safe;
  for (const m of main.matchAll(/<h[1-5]\b[^>]*>([\s\S]*?)<\/h[1-5]>/gi)) {
    if (sections.headings.length >= 24) break;
    sections.headings.push(clean(m[1]).slice(0, 140));
  }
  for (const m of main.matchAll(/<(pre|math)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const arr = m[1].toLowerCase() === "pre" ? sections.code : sections.math;
    if (arr.length < 4)
      arr.push(
        decode(m[2].replace(/<[^>]+>/g, ""))
          .trim()
          .slice(0, 800),
      );
  }
  for (const t of main.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    if (sections.tables.length >= 2) break;
    const rows: string[][] = [];
    for (const r of t[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      if (rows.length === 8) break;
      const row: string[] = [];
      for (const cell of r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)) {
        if (row.length === 6) break;
        row.push(clean(cell[1]).slice(0, 80));
      }
      if (row.length) rows.push(row);
    }
    if (rows.length) sections.tables.push(rows);
  }
  if (!/<meta\b[^>]*(nofollow|none)[^>]*>/i.test(safe))
    for (const a of main.matchAll(/<a\s[^>]{1,2048}>/gi)) {
      if (sections.links.length === 16) break;
      if (/nofollow|sponsored|ugc|\bdownload\b/i.test(a[0])) continue;
      const v = a[0].match(/\shref\s*=\s*["']([^"'#\s]+)["']/i)?.[1];
      if (!v) continue;
      try {
        const link = new URL(decode(v), url);
        if (
          link.origin !== url.origin ||
          link.username ||
          link.password ||
          link.search ||
          link.href.length > 400 ||
          link.href === url.href ||
          /(?:log[io]n|logout|signout|delete|unsubscribe|remove|admin|account|\/api\/|\/auth\/|\.(?:png|jpg|gif|zip|tar|ico|webp|mp4|mp3)$)/i.test(
            link.pathname,
          )
        )
          continue;
        if (!sections.links.includes(link.href)) sections.links.push(link.href);
      } catch {}
    }
  const text = main
    .split(/<\/(?:p|h[1-6]|li|tr|article|section|div|pre)>|<br\s*\/?>/i)
    .map(clean)
    .filter(Boolean)
    .join("\n");
  return { content: text, title };
}
export async function readPdf(r: Response, sections: Sections) {
  const max = 3 * 1024 * 1024,
    reader = r.body?.getReader();
  if (!reader) throw new Input("PDF が空です。");
  const data = new Uint8Array(max);
  let n = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength + n > max)
        throw new Input("PDF は 3 MiB まで対応します。");
      data.set(value, n);
      n += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-")
    throw new Input("PDF ヘッダを確認できません。");
  try {
    const { getDocumentProxy, extractText } = await import("unpdf");
    const doc = await getDocumentProxy(data.slice(0, n), {
      verbosity: 0,
      useWasm: false,
      isEvalSupported: false,
      disableFontFace: true,
      stopAtErrors: true,
      useSystemFonts: false,
      maxImageSize: 1,
    } as any);
    try {
      const { text, totalPages } = await extractText(doc, {
        pages: [1, 2, 3, 4, 5, 6, 7, 8],
        mergePages: false,
      });
      sections.pdf_pages = totalPages;
      const visible = text
        .map((t, i) => (t.trim() ? "[p." + (i + 1) + "] " + t.trim() : ""))
        .filter(Boolean);
      if (!visible.length) throw new Error("empty");
      return visible.join("\n\n");
    } finally {
      await doc.loadingTask.destroy();
    }
  } catch {
    throw new Input(
      "この PDF から本文を取得できません。画像のみの PDF・暗号化 PDF は対象外です。",
    );
  }
}
export function passage(text: string, query: string) {
  const tokens = new Set(
    (
      query
        .normalize("NFKC")
        .toLowerCase()
        .match(/[a-z0-9_]+|[\u3040-\u9fff]{1,3}/g) || []
    ).slice(0, 24),
  );
  const found: {
    start: number;
    end: number;
    matches: number;
    excerpt: string;
  }[] = [];
  for (let start = 0; start < text.length; start += 220) {
    const excerpt = text.slice(start, start + 300),
      n = excerpt.normalize("NFKC").toLowerCase();
    const matches = [...tokens].filter((w) => n.includes(w)).length;
    if (matches)
      found.push({ start, end: start + excerpt.length, matches, excerpt });
  }
  return found.sort((a, b) => b.matches - a.matches).slice(0, 2);
}
