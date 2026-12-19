import { logEvent } from "../../../../../lib/events";
import { body, route } from "../../../../../lib/http";
import { saveStockRows } from "../../../../../lib/inventory";
import { ImportRows } from "../../../../../lib/schemas";
import { signedIn } from "../../../../../lib/session";
import { myShelf } from "../../../../../lib/stock";

/** Saves the checked rows. Rows that match no part are kept as text (BR-18). */
export const POST = route(async (request) => {
  const { scope, rows } = ImportRows.parse(await body(request));
  await saveStockRows(await myShelf(scope), rows.map((r) => ({ raw: r.raw, partId: r.part?.id ?? null, qty: r.qty, price: r.price, condition: r.condition })));
  await logEvent("stock_imported", (await signedIn()).id, { scope, rows: rows.length, matched: rows.filter((r) => r.part).length });
});
