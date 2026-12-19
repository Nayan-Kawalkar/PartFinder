import { moneySaved } from "./money";
import type { Category, Factory, FactoryStats, ShortageArea } from "./types";

// Shared by the backend and the demo data, so both count the same way.

export const STATS_DAYS = 30;
const DAY = 86_400_000;
const minutes = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 60_000;
const average = (list: number[]) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);

/** `status` already says "expired" for an open request older than 30 minutes. */
export interface StatRow { status: string; createdAt: string; acceptedAt: string | null; breakdownStartedAt: string; resolvedAt: string | null }

/** One factory's last 30 days (G2): requests, time to the first accept, downtime, and money saved (BR-9). */
export function factoryStats(rows: StatRow[], f: Pick<Factory, "downtimeCostPerHour" | "typicalWaitHours">, days = STATS_DAYS): FactoryStats {
  const since = Date.now() - days * DAY;
  const list = rows.filter((r) => Date.parse(r.createdAt) >= since);
  const downtime = list.filter((r) => r.status === "delivered" && r.resolvedAt).map((r) => minutes(r.breakdownStartedAt, r.resolvedAt!));
  return {
    days,
    requests: list.length,
    delivered: downtime.length,
    expired: list.filter((r) => r.status === "expired").length,
    avgAcceptMinutes: average(list.flatMap((r) => (r.acceptedAt ? [minutes(r.createdAt, r.acceptedAt)] : []))),
    avgDowntimeMinutes: average(downtime),
    savedInr: downtime.reduce((sum, m) => sum + moneySaved(m * 60_000, f.downtimeCostPerHour, f.typicalWaitHours), 0),
  };
}

export interface ShortageRow { area: string; category: Category | "other"; requests: number; lat: number; lng: number }

/** Rows of (area, part type) into one pin per area, busiest first. Only counts: never which factory asked. */
export function groupShortage(rows: ShortageRow[]): ShortageArea[] {
  const areas = new Map<string, ShortageArea & { weight: number }>();
  for (const r of rows) {
    const a = areas.get(r.area) ?? { area: r.area, lat: 0, lng: 0, requests: 0, categories: [], weight: 0 };
    // Weighted by requests, because one area can hold factories some distance apart.
    a.lat = (a.lat * a.weight + r.lat * r.requests) / (a.weight + r.requests);
    a.lng = (a.lng * a.weight + r.lng * r.requests) / (a.weight + r.requests);
    a.weight += r.requests;
    a.requests += r.requests;
    const same = a.categories.find((c) => c.category === r.category);
    if (same) same.requests += r.requests;
    else a.categories.push({ category: r.category, requests: r.requests });
    areas.set(r.area, a);
  }
  return [...areas.values()]
    .map(({ area, lat, lng, requests, categories }) => ({ area, lat, lng, requests, categories: categories.sort((x, y) => y.requests - x.requests) }))
    .sort((a, b) => b.requests - a.requests || a.area.localeCompare(b.area));
}
