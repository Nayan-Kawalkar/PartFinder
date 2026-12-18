import { body, notFound, route } from "../../../lib/http";
import { toInventory, type InventoryRow } from "../../../lib/rows";
import { NewStock, scope, Stock, uuid } from "../../../lib/schemas";
import { myShelf, myShelves } from "../../../lib/stock";
import { db, ok } from "../../../lib/supabase";

const toRow = (s: ReturnType<typeof Stock.parse>) =>
  ({ qty: s.qty, price: s.price, condition: s.condition, min_keep: s.minKeep, available_to_others: s.availableToOthers, updated_at: new Date().toISOString() });
const idOf = (request: Request) => uuid.parse(new URL(request.url).searchParams.get("id"));

/** The newest 1,000 rows, which is Supabase's own limit for one answer. */
export const GET = route(async (request) => {
  const shelf = await myShelf(scope.parse(new URL(request.url).searchParams.get("scope")));
  const { data, error } = await db().from("inventory").select("*, part:parts!inventory_part_id_fkey(*)").eq("seller_id", shelf).order("updated_at", { ascending: false });
  return ok({ data: data as unknown as InventoryRow[], error }).map(toInventory);
});

/** Adding a part that is already on the shelf updates it. */
export const POST = route(async (request) => {
  const input = NewStock.parse(await body(request));
  ok(await db().from("inventory").upsert({ ...toRow(input), seller_id: await myShelf(input.scope), part_id: input.partId }, { onConflict: "seller_id,part_id" }));
});

export const PATCH = route(async (request) => {
  const input = Stock.parse(await body(request));
  const changed = ok(await db().from("inventory").update(toRow(input)).eq("id", idOf(request)).in("seller_id", await myShelves()).select("id"));
  if (!changed?.length) throw notFound("This stock item");
});

export const DELETE = route(async (request) => {
  ok(await db().from("inventory").delete().eq("id", idOf(request)).in("seller_id", await myShelves()));
});
