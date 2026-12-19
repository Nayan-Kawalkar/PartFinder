import type { FactoryStats } from "@/lib/types";
import { factoryStats, STATS_DAYS } from "../../../../frontend/lib/stats";
import { route } from "../../../lib/http";
import { statusOf } from "../../../lib/rows";
import { engineer } from "../../../lib/session";
import { db, found, ok } from "../../../lib/supabase";

/** This factory's last 30 days (G2): requests, time to the first accept, downtime, and money saved (BR-9). */
export const GET = route(async (): Promise<FactoryStats> => {
  const { factoryId } = await engineer();
  const since = new Date(Date.now() - STATS_DAYS * 86_400_000).toISOString();
  const [rows, factory] = await Promise.all([
    db().from("requests").select("status, created_at, accepted_at, breakdown_started_at, resolved_at").eq("factory_id", factoryId).gte("created_at", since).limit(1000).then(ok),
    db().from("factories").select("downtime_cost_per_hour, typical_wait_hours").eq("id", factoryId).maybeSingle().then((a) => found(a)),
  ]);
  return factoryStats(
    (rows ?? []).map((r) => ({ status: statusOf(r), createdAt: r.created_at, acceptedAt: r.accepted_at, breakdownStartedAt: r.breakdown_started_at, resolvedAt: r.resolved_at })),
    { downtimeCostPerHour: factory.downtime_cost_per_hour, typicalWaitHours: factory.typical_wait_hours },
  );
});
