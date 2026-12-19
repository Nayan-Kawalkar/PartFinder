import { body, route, type WithId } from "../../../../../lib/http";
import { logEvent, minutesSince } from "../../../../../lib/events";
import { Accept } from "../../../../../lib/schemas";
import { seller } from "../../../../../lib/session";
import { db, ok } from "../../../../../lib/supabase";

/** First shop wins. `won: false` means another shop was faster, or the request is closed. */
export const POST = route<WithId>(async (request, { params }) => {
  const user = await seller();
  const { sellerId } = user;
  const { id } = await params;
  const { price, etaMinutes, fulfilment, addToStock } = Accept.parse(await body(request));
  const won: boolean = ok(await db().rpc("accept_request", { p_request: id, p_seller: sellerId, p_price: price, p_eta: etaMinutes, p_fulfilment: fulfilment }));
  const answer = ok(await db().from("responses").select("offered_part_id, created_at, request:requests!responses_request_id_fkey(breakdown_started_at)").eq("request_id", id).eq("seller_id", sellerId).maybeSingle());
  if (won && addToStock && answer?.offered_part_id) {
    ok(await db().from("inventory").upsert({ seller_id: sellerId, part_id: answer.offered_part_id, qty: 1, price, condition: "new", updated_at: new Date().toISOString() }, { onConflict: "seller_id,part_id" }));
  }
  if (answer) {
    await logEvent("seller_response", user.id, { request_id: id, answer: won ? "accepted" : "too_late", response_seconds: minutesSince(answer.created_at) * 60 });
    const started = (answer.request as unknown as { breakdown_started_at: string } | null)?.breakdown_started_at;
    if (won && started) await logEvent("request_accepted", user.id, { request_id: id, minutes_since_breakdown: minutesSince(started) });
  }
  return { won };
});
