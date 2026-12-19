import { route, type WithId } from "../../../../../lib/http";
import { logEvent } from "../../../../../lib/events";
import { engineer } from "../../../../../lib/session";
import { db, ok } from "../../../../../lib/supabase";
import { later, syncMessages } from "../../../../../lib/telegram/alerts";

export const POST = route<WithId>(async (_, { params }) => {
  const user = await engineer();
  const { id } = await params;
  const changed = ok(await db().from("requests").update({ status: "cancelled", resolved_at: new Date().toISOString() }).eq("id", id).eq("factory_id", user.factoryId).in("status", ["open", "accepted"]).select("id"));
  if (changed?.length) {
    await logEvent("request_cancelled", user.id, { request_id: id });
    later(() => syncMessages(id)); // every shop's Telegram alert now says "Cancelled"
  }
});
