import { body, route } from "../../../lib/http";
import { fromFactory, toFactory } from "../../../lib/rows";
import { Factory } from "../../../lib/schemas";
import { engineer } from "../../../lib/session";
import { db, found, ok } from "../../../lib/supabase";

export const GET = route(async () => toFactory(found(await db().from("factories").select("*").eq("id", (await engineer()).factoryId).maybeSingle())));

export const PATCH = route(async (request) => {
  const { factoryId } = await engineer();
  ok(await db().from("factories").update(fromFactory(Factory.parse(await body(request)))).eq("id", factoryId));
});
