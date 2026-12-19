import { route, type WithId } from "../../../../../lib/http";
import { logEvent, minutesSince } from "../../../../../lib/events";
import { seller } from "../../../../../lib/session";
import { db, ok } from "../../../../../lib/supabase";

export const POST = route<WithId>(async (_, { params }) => {
  const user = await seller();
  const { id } = await params;
  const changed = ok(await db().from("responses").update({ status: "declined", updated_at: new Date().toISOString() }).eq("request_id", id).eq("seller_id", user.sellerId).in("status", ["notified", "viewed"]).select("created_at"));
  if (changed?.length) await logEvent("seller_response", user.id, { request_id: id, answer: "declined", response_seconds: minutesSince(changed[0].created_at) * 60 });
});
