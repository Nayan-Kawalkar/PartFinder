import { loadCatalogue } from "../../../../../ai/catalogue";
import { previewStockSheet } from "../../../../../ai/sheet";
import { badInput, route } from "../../../../../lib/http";
import { ImportMapping, scope } from "../../../../../lib/schemas";
import { myShelf } from "../../../../../lib/stock";

export const maxDuration = 60;

/** Reads a stock sheet (CSV or Excel .xlsx) and matches its rows. Saves nothing. `mapping` is the person's own choice of columns. */
export const POST = route(async (request) => {
  if (Number(request.headers.get("content-length")) > 2_000_000) throw badInput("The sheet is larger than 2 MB");
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const side = scope.parse(form?.get("scope"));
  await myShelf(side);
  if (!(file instanceof File) || !file.size) throw badInput("Send the sheet in the form field `file`");
  const mapping = form!.get("mapping");
  let columns;
  try { columns = mapping ? ImportMapping.parse(JSON.parse(String(mapping))) : undefined; } catch { throw badInput("mapping is not valid"); }
  return previewStockSheet(Buffer.from(await file.arrayBuffer()), side === "factory" ? "used" : "new", await loadCatalogue(), columns);
});
