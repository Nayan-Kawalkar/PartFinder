import { route, type WithId } from "../../../../../lib/http";
import { engineer } from "../../../../../lib/session";
import { db, ok } from "../../../../../lib/supabase";

export const POST = route<WithId>(async (_, { params }) => {
  const { factoryId } = await engineer();
  ok(await db().from("requests").update({ status: "cancelled", resolved_at: new Date().toISOString() }).eq("id", (await params).id).eq("factory_id", factoryId).in("status", ["open", "accepted"]));
});
