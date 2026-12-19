import { logEvent } from "../../../../../lib/events";
import { body, route } from "../../../../../lib/http";
import { ImportRows } from "../../../../../lib/schemas";
import { signedIn } from "../../../../../lib/session";
import { myShelf } from "../../../../../lib/stock";
import { db, ok } from "../../../../../lib/supabase";

/**
 * Saves the checked rows. A part that is already on the shelf is updated, and keeps its own "keep at least" and "offer to others".
 * Rows that match no part are kept as text (BR-18).
 */
export const POST = route(async (request) => {
  const { scope, rows } = ImportRows.parse(await body(request));
  const seller_id = await myShelf(scope);
  const updated_at = new Date().toISOString();
  const save = async (key: "part_id" | "free_text", idOf: (r: (typeof rows)[number]) => string | undefined) => {
    // The last row wins when a sheet lists the same part twice: Postgres refuses to update one row twice in one go.
    const unique = new Map(rows.flatMap((r) => { const id = idOf(r); return id ? [[id, { seller_id, [key]: id, qty: r.qty ?? 0, price: r.price, condition: r.condition, updated_at }] as const] : []; }));
    if (unique.size) ok(await db().from("inventory").upsert([...unique.values()], { onConflict: `seller_id,${key}` }));
  };
  await save("part_id", (r) => r.part?.id);
  await save("free_text", (r) => (r.part ? undefined : r.raw.slice(0, 200)));
  await logEvent("stock_imported", (await signedIn()).id, { scope, rows: rows.length, matched: rows.filter((r) => r.part).length });
});
