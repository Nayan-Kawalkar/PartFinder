import { route, type WithId } from "../../../../../lib/http";
import { engineer } from "../../../../../lib/session";
import { db, ok } from "../../../../../lib/supabase";

/** The part has arrived. The database adds one completed order to the shop. */
export const POST = route<WithId>(async (_, { params }) => {
  const { factoryId } = await engineer();
  ok(await db().from("requests").update({ status: "delivered", resolved_at: new Date().toISOString() }).eq("id", (await params).id).eq("factory_id", factoryId).eq("status", "accepted"));
});
