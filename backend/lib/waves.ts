import { logEvent } from "./events";
import { toPart, type RequestRow } from "./rows";
import { alertTargets, factoryPlace } from "./stock";
import { db, ok } from "./supabase";
import { later, sendAlerts } from "./telegram/alerts";

const TEN_MINUTES = 10 * 60_000;
const HALF_HOUR = 30 * 60_000;

/**
 * BR-16: when nobody has accepted after 10 minutes, the next shops are alerted.
 * It runs when the factory's app reads its requests, which it does every 2 seconds while open, so no timer has to run.
 * Returns true when it alerted someone, so the caller reads the request again.
 */
export async function sendDueWaves(rows: RequestRow[], factoryId: string): Promise<boolean> {
  const due = rows.filter((r) => {
    const age = Date.now() - Date.parse(r.created_at);
    return r.status === "open" && r.waves === 1 && age >= TEN_MINUTES && age < HALF_HOUR;
  });
  if (!due.length) return false;
  const from = await factoryPlace(factoryId);
  let alerted = false;
  for (const r of due) {
    const targets = await alertTargets(r.part && toPart(r.part), from, r.radius_m, r.allow_substitutes, new Set(r.responses.map((a) => a.seller_id)));
    // With no shops left, this still marks the second wave as done, so the search is not repeated every 2 seconds.
    const sent: number = ok(await db().rpc("send_next_wave", { p_request: r.id, p_targets: targets }));
    if (sent) {
      alerted = true;
      await logEvent("second_wave", null, { request_id: r.id, sellers_alerted: sent });
      later(() => sendAlerts(r.id, 2));
    }
  }
  return alerted;
}
