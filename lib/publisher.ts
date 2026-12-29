import { indexCatalog, rankCatalog, type RecordRow } from "./catalog";
declare const __LOCAL_CATALOG__: string;
const rows: RecordRow[] = JSON.parse(__LOCAL_CATALOG__);
export type Entry = RecordRow & { weight: number; project: string };
export const credit = "";
export const hasCatalog = rows.length > 0;
let index: ReturnType<typeof indexCatalog> | undefined;
export async function publicationSearch(query: string): Promise<Entry[]> {
  index ??= indexCatalog(rows);
  return rankCatalog(index, query);
}
