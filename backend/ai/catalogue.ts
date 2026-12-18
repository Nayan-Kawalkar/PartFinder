import type { Part } from "@/lib/types";
import { PARTS } from "../../frontend/mocks/data";
import { toPart, type PartRow } from "../lib/rows";
import { db, ok } from "../lib/supabase";

let saved: { parts: Part[]; until: number } | undefined;

/** Every part in the database, kept for a minute. Reads the first 1,000 only: past that, search in SQL instead of in memory. */
export async function loadCatalogue(): Promise<Part[]> {
  if (!saved || saved.until < Date.now()) {
    const rows: PartRow[] = ok(await db().from("parts").select("*").order("id")) ?? [];
    saved = { parts: rows.map(toPart), until: Date.now() + 60_000 };
  }
  return saved.parts;
}

/** The same parts the app shows in demo data mode. Used only without a login (AI_WITHOUT_LOGIN) and in tests. */
export const demoCatalogue = async () => PARTS;
