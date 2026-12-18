import { body, route } from "../../../lib/http";
import { toShop } from "../../../lib/rows";
import { Shop } from "../../../lib/schemas";
import { seller } from "../../../lib/session";
import { db, found, ok } from "../../../lib/supabase";

export const GET = route(async () => toShop(found(await db().from("sellers").select("*").eq("id", (await seller()).sellerId).maybeSingle())));

/** `Shop` drops every other field, so nobody can mark their own shop as verified. */
export const PATCH = route(async (request) => {
  const { sellerId } = await seller();
  ok(await db().from("sellers").update(Shop.parse(await body(request))).eq("id", sellerId));
});
