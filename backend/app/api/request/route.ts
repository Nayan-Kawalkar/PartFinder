import { body, route } from "../../../lib/http";
import { logEvent } from "../../../lib/events";
import { photoId, REQUEST, toRequest, type RequestRow } from "../../../lib/rows";
import { NewRequest } from "../../../lib/schemas";
import { engineer } from "../../../lib/session";
import { alertTargets, factoryPlace, partById } from "../../../lib/stock";
import { db, ok } from "../../../lib/supabase";
import { later, sendAlerts } from "../../../lib/telegram/alerts";
import { sendDueWaves } from "../../../lib/waves";

const list = async (factoryId: string) => {
  const { data, error } = await db().from("requests").select(REQUEST).eq("factory_id", factoryId).order("created_at", { ascending: false }).limit(100);
  return ok({ data: data as unknown as RequestRow[], error });
};

export const GET = route(async () => {
  const { factoryId } = await engineer();
  const rows = await list(factoryId);
  return ((await sendDueWaves(rows, factoryId)) ? await list(factoryId) : rows).map(toRequest);
});

/** Sends an urgent request: shops that list the part first, then safe replacements, then shops to ask. Closest first in each group. */
export const POST = route(async (request) => {
  const user = await engineer();
  const input = NewRequest.parse(await body(request));
  const [part, factory] = await Promise.all([input.partId ? partById(input.partId) : null, factoryPlace(user.factoryId)]);
  const targets = await alertTargets(part, factory, input.radiusM, input.allowSubstitutes);

  // Ids sent by the browser only count if they belong to this person.
  const scan = photoId(input.photoUrl);
  const [photo, machine] = await Promise.all([
    scan ? db().from("scans").select("id").eq("id", scan).eq("user_id", user.id).maybeSingle().then(ok) : null,
    input.machineId ? db().from("machines").select("id").eq("id", input.machineId).eq("factory_id", user.factoryId).eq("archived", false).maybeSingle().then(ok) : null,
  ]);
  const started = Math.min(Date.parse(input.breakdownStartedAt), Date.now()); // a phone's clock can be ahead
  const result: { requestId: string; notifiedSellers: number; existing?: boolean } = ok(await db().rpc("create_request", {
    p_factory: user.factoryId, p_user: user.id, p_targets: targets,
    p_request: {
      part_id: part?.id ?? null, description: input.description ?? null, photo_id: photo?.id ?? null, machine_id: machine?.id ?? null,
      allow_substitutes: input.allowSubstitutes, radius_m: input.radiusM, breakdown_started_at: new Date(started).toISOString(),
    },
  }));
  if (!result.existing) {
    await logEvent("request_sent", user.id, { request_id: result.requestId, sellers_alerted: result.notifiedSellers, known_part: !!part });
    later(() => sendAlerts(result.requestId, 1)); // D2: shops with Telegram get the alert in seconds
  }
  return result;
});
