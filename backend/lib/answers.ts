import { logEvent, minutesSince } from "./events";
import { db, ok } from "./supabase";

// A shop's answer to a request, the same from the website and from Telegram.

export interface AcceptInput { price: number; etaMinutes: number; fulfilment: "deliver" | "pickup"; addToStock: boolean }

/** First shop wins (BR-3). `false` means another shop was faster, or the request is closed. */
export async function acceptRequest(id: string, sellerId: string, userId: string | null, { price, etaMinutes, fulfilment, addToStock }: AcceptInput): Promise<boolean> {
  const won: boolean = ok(await db().rpc("accept_request", { p_request: id, p_seller: sellerId, p_price: price, p_eta: etaMinutes, p_fulfilment: fulfilment }));
  const answer = ok(await db().from("responses").select("offered_part_id, created_at, request:requests!responses_request_id_fkey(breakdown_started_at)").eq("request_id", id).eq("seller_id", sellerId).maybeSingle());
  if (won && addToStock && answer?.offered_part_id) {
    ok(await db().from("inventory").upsert({ seller_id: sellerId, part_id: answer.offered_part_id, qty: 1, price, condition: "new", updated_at: new Date().toISOString() }, { onConflict: "seller_id,part_id" }));
  }
  if (answer) {
    await logEvent("seller_response", userId, { request_id: id, answer: won ? "accepted" : "too_late", response_seconds: minutesSince(answer.created_at) * 60 });
    const started = (answer.request as unknown as { breakdown_started_at: string } | null)?.breakdown_started_at;
    if (won && started) await logEvent("request_accepted", userId, { request_id: id, minutes_since_breakdown: minutesSince(started) });
  }
  return won;
}

/** "No" or "Decline". Only an answer that is still open can change. True when it changed. */
export async function declineRequest(id: string, sellerId: string, userId: string | null): Promise<boolean> {
  const changed = ok(await db().from("responses").update({ status: "declined", updated_at: new Date().toISOString() }).eq("request_id", id).eq("seller_id", sellerId).in("status", ["notified", "viewed"]).select("created_at"));
  if (changed?.length) await logEvent("seller_response", userId, { request_id: id, answer: "declined", response_seconds: minutesSince(changed[0].created_at) * 60 });
  return !!changed?.length;
}
