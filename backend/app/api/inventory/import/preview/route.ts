import { loadCatalogue } from "../../../../../ai/catalogue";
import { badInput, HttpError, route } from "../../../../../lib/http";
import { ImportMapping, scope } from "../../../../../lib/schemas";
import { myShelf } from "../../../../../lib/stock";
import { previewSheet } from "../../../../../../frontend/lib/stock-sheet";

/** Reads a stock sheet and matches its rows. Saves nothing. CSV only for now: the AI version will add Excel. */
export const POST = route(async (request) => {
  if (Number(request.headers.get("content-length")) > 2_000_000) throw badInput("The sheet is larger than 2 MB");
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const side = scope.parse(form?.get("scope"));
  await myShelf(side);
  if (!(file instanceof File) || !file.size) throw badInput("Send the sheet in the form field `file`");
  if (!/\.csv$/i.test(file.name)) throw new HttpError(415, "CSV_ONLY", "Save the sheet as CSV first");
  const mapping = form!.get("mapping");
  let columns;
  try { columns = mapping ? ImportMapping.parse(JSON.parse(String(mapping))) : undefined; } catch { throw badInput("mapping is not valid"); }
  return previewSheet(await file.text(), side === "factory" ? "used" : "new", await loadCatalogue(), columns);
});
