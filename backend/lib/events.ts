import { db } from "./supabase";

/** Events for the pitch numbers (APP_SPEC section 11). Totals are on the admin page. */
export type EventName =
  | "identify_completed" | "search_completed" | "request_sent" | "second_wave" | "seller_response" | "request_accepted"
  | "part_received" | "request_cancelled" | "request_rated" | "stock_imported" | "telegram_connected";
export const EVENT_NAMES: EventName[] = [
  "identify_completed", "search_completed", "request_sent", "second_wave", "seller_response", "request_accepted",
  "part_received", "request_cancelled", "request_rated", "stock_imported", "telegram_connected",
];

/** Saves one event. Never makes the request it belongs to fail: a missing event is only a missing number. */
export async function logEvent(name: EventName, userId: string | null, props: Record<string, string | number | boolean | null> = {}) {
  try {
    const { error } = await db().from("events").insert({ name, user_id: userId, props });
    if (error) console.warn(`[events] ${name} not saved: ${error.message}`);
  } catch (e) {
    console.warn(`[events] ${name} not saved`, e instanceof Error ? e.message : e);
  }
}

export const minutesSince = (iso: string, until = Date.now()) => Math.max(0, Math.round((until - Date.parse(iso)) / 60_000));
