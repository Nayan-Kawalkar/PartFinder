import { notFound, route, body } from "../../../../lib/http";
import { toAdminShop, type AdminShopRow } from "../../../../lib/rows";
import { ShopChange, uuid } from "../../../../lib/schemas";
import { admin } from "../../../../lib/session";
import { db, ok } from "../../../../lib/supabase";

/** Every shop, hidden ones first, then the ones waiting to be verified. A factory's own spares are not listed: they are not a shop. */
export const GET = route(async () => {
  await admin();
  const { data, error } = await db().from("sellers").select("*").is("factory_id", null).order("name").limit(1000);
  return ok({ data: data as unknown as AdminShopRow[], error }).map(toAdminShop).sort((a, b) => Number(b.hidden) - Number(a.hidden) || Number(a.verified) - Number(b.verified));
});

/** `?id=` with `{ verified }` or `{ hidden }`. Showing a hidden shop again also clears its wrong-part flags. */
export const PATCH = route(async (request) => {
  await admin();
  const id = uuid.parse(new URL(request.url).searchParams.get("id"));
  const { verified, hidden } = ShopChange.parse(await body(request));
  const change = { ...(verified !== undefined && { verified }), ...(hidden !== undefined && { hidden, ...(!hidden && { wrong_part_flags: 0 }) }) };
  const changed = ok(await db().from("sellers").update(change).eq("id", id).is("factory_id", null).select("id"));
  if (!changed?.length) throw notFound("This shop");
});
