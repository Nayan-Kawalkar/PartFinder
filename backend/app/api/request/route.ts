import type { SellerStock } from "@/lib/types";
import { body, route } from "../../../lib/http";
import { photoId, REQUEST, toRequest, type RequestRow } from "../../../lib/rows";
import { NewRequest } from "../../../lib/schemas";
import { engineer } from "../../../lib/session";
import { factoryPlace, findStock, partById, shopsToAsk } from "../../../lib/stock";
import { db, ok } from "../../../lib/supabase";

const MAX_ALERTS = 10; // BR-2

export const GET = route(async () => {
  const { data, error } = await db().from("requests").select(REQUEST).eq("factory_id", (await engineer()).factoryId).order("created_at", { ascending: false }).limit(100);
  return ok({ data: data as unknown as RequestRow[], error }).map(toRequest);
});

/** Sends an urgent request: shops that list the part first, then safe replacements, then shops to ask. Closest first in each group. */
export const POST = route(async (request) => {
  const user = await engineer();
  const input = NewRequest.parse(await body(request));
  const [part, factory] = await Promise.all([input.partId ? partById(input.partId) : null, factoryPlace(user.factoryId)]);

  const targets = new Map<string, object>();
  const add = (partId: string) => (s: SellerStock) => {
    if (!s.callOnly && !targets.has(s.sellerId)) targets.set(s.sellerId, { seller_id: s.sellerId, kind: "listed", offered_part_id: partId, price: s.price, condition: s.condition, distance_m: s.distanceM });
  };
  if (part) {
    const { exact, substitutes } = await findStock(part, factory, input.radiusM);
    exact.forEach(add(part.id));
    if (input.allowSubstitutes) substitutes.forEach((s) => s.sellers.forEach(add(s.part.id)));
  }
  if (targets.size < MAX_ALERTS) {
    for (const s of await shopsToAsk(part, factory, input.radiusM, new Set(targets.keys()))) targets.set(s.id, { seller_id: s.id, kind: "ask", distance_m: s.distance_m });
  }

  // Ids sent by the browser only count if they belong to this person.
  const scan = photoId(input.photoUrl);
  const [photo, machine] = await Promise.all([
    scan ? db().from("scans").select("id").eq("id", scan).eq("user_id", user.id).maybeSingle().then(ok) : null,
    input.machineId ? db().from("machines").select("id").eq("id", input.machineId).eq("factory_id", user.factoryId).maybeSingle().then(ok) : null,
  ]);
  const started = Math.min(Date.parse(input.breakdownStartedAt), Date.now()); // a phone's clock can be ahead
  return ok(await db().rpc("create_request", {
    p_factory: user.factoryId, p_user: user.id, p_targets: [...targets.values()].slice(0, MAX_ALERTS),
    p_request: {
      part_id: part?.id ?? null, description: input.description ?? null, photo_id: photo?.id ?? null, machine_id: machine?.id ?? null,
      allow_substitutes: input.allowSubstitutes, radius_m: input.radiusM, breakdown_started_at: new Date(started).toISOString(),
    },
  }));
});
