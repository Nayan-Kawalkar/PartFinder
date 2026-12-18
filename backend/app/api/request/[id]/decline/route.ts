import { route, type WithId } from "../../../../../lib/http";
import { seller } from "../../../../../lib/session";
import { db, ok } from "../../../../../lib/supabase";

export const POST = route<WithId>(async (_, { params }) => {
  const { sellerId } = await seller();
  ok(await db().from("responses").update({ status: "declined", updated_at: new Date().toISOString() }).eq("request_id", (await params).id).eq("seller_id", sellerId).in("status", ["notified", "viewed"]));
});
