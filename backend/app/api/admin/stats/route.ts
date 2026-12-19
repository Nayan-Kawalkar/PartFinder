import type { AdminStats } from "@/lib/types";
import { EVENT_NAMES } from "../../../../lib/events";
import { route } from "../../../../lib/http";
import { admin } from "../../../../lib/session";
import { db, ok } from "../../../../lib/supabase";

/** Totals for the pitch, last 30 days (APP_SPEC section 11). Counts only: no names, no photos. */
export const GET = route(async (): Promise<AdminStats> => {
  await admin();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const count = async (query: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
    const { count: n, error } = await query;
    ok({ data: null, error });
    return n ?? 0;
  };
  const head = { count: "exact", head: true } as const;
  const [factories, shops, unverifiedShops, hiddenShops, requests, delivered, accepted, events] = await Promise.all([
    count(db().from("factories").select("id", head)),
    count(db().from("sellers").select("id", head).is("factory_id", null)),
    count(db().from("sellers").select("id", head).is("factory_id", null).eq("verified", false)),
    count(db().from("sellers").select("id", head).is("factory_id", null).eq("hidden", true)),
    count(db().from("requests").select("id", head).gte("created_at", since)),
    count(db().from("requests").select("id", head).gte("created_at", since).eq("status", "delivered")),
    db().from("requests").select("created_at, accepted_at").gte("created_at", since).not("accepted_at", "is", null).limit(1000).then(ok),
    Promise.all(EVENT_NAMES.map(async (name) => ({ name, count: await count(db().from("events").select("id", head).eq("name", name).gte("created_at", since)) }))),
  ]);
  const waits = (accepted ?? []).map((r) => (Date.parse(r.accepted_at!) - Date.parse(r.created_at)) / 60_000);
  return {
    factories, shops, unverifiedShops, hiddenShops, requests, delivered,
    avgAcceptMinutes: waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : null,
    events,
  };
});
