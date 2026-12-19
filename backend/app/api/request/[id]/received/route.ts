import { route, type WithId } from "../../../../../lib/http";
import { logEvent, minutesSince } from "../../../../../lib/events";
import { engineer } from "../../../../../lib/session";
import { db, ok } from "../../../../../lib/supabase";

/** The part has arrived. The database adds one completed order to the shop. */
export const POST = route<WithId>(async (_, { params }) => {
  const user = await engineer();
  const { id } = await params;
  const changed = ok(await db().from("requests").update({ status: "delivered", resolved_at: new Date().toISOString() }).eq("id", id).eq("factory_id", user.factoryId).eq("status", "accepted").select("breakdown_started_at"));
  if (changed?.length) await logEvent("part_received", user.id, { request_id: id, downtime_minutes: minutesSince(changed[0].breakdown_started_at) });
});
