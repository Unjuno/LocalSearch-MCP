import { rankCatalog, type RecordRow } from "./catalog";
declare const __LOCAL_CATALOG__: string;
const rows: RecordRow[] = JSON.parse(__LOCAL_CATALOG__);
export type Entry = RecordRow & {weight: number; project: string};
export const credit = "";
export const hasCatalog = rows.length > 0;
export async function publicationSearch(query: string): Promise<Entry[]> {
  return rankCatalog(rows, query);
}
