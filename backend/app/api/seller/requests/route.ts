import { route } from "../../../../lib/http";
import { INCOMING, toIncoming, type IncomingRow } from "../../../../lib/rows";
import { seller } from "../../../../lib/session";
import { db, ok } from "../../../../lib/supabase";

/** Requests this shop was alerted about, newest first. Opening the list is what marks them as viewed. */
export const GET = route(async () => {
  const { sellerId } = await seller();
  const { data, error } = await db().from("responses").select(INCOMING).eq("seller_id", sellerId).order("created_at", { ascending: false }).limit(50);
  const rows = ok({ data: data as unknown as IncomingRow[], error });
  if (rows.some((r) => r.status === "notified")) {
    ok(await db().from("responses").update({ status: "viewed", updated_at: new Date().toISOString() }).eq("seller_id", sellerId).eq("status", "notified"));
  }
  return rows.map(toIncoming);
});
