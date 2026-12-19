import type { Condition } from "@/lib/types";
import { db, ok } from "./supabase";

export interface StockRowToSave { raw: string; partId: string | null; qty: number | null; price: number | null; condition: Condition }

/**
 * Saves checked rows, from an import or from Telegram. A part that is already on the shelf is updated, and keeps its own
 * "keep at least" and "offer to others". Rows that match no part are kept as text (BR-18).
 */
export async function saveStockRows(sellerId: string, rows: StockRowToSave[]) {
  const updated_at = new Date().toISOString();
  const save = async (key: "part_id" | "free_text", idOf: (r: StockRowToSave) => string | null) => {
    // The last row wins when a sheet lists the same part twice: Postgres refuses to update one row twice in one go.
    const unique = new Map(rows.flatMap((r) => {
      const id = idOf(r);
      return id ? [[id, { seller_id: sellerId, [key]: id, qty: r.qty ?? 0, price: r.price, condition: r.condition, updated_at }] as const] : [];
    }));
    if (unique.size) ok(await db().from("inventory").upsert([...unique.values()], { onConflict: `seller_id,${key}` }));
  };
  await save("part_id", (r) => r.partId);
  await save("free_text", (r) => (r.partId ? null : r.raw.slice(0, 200) || null));
}
