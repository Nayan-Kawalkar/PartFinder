import { body, HttpError, route, type WithId } from "../../../../../lib/http";
import { logEvent } from "../../../../../lib/events";
import { Rating } from "../../../../../lib/schemas";
import { engineer } from "../../../../../lib/session";
import { db, found, ok } from "../../../../../lib/supabase";

/** Stars for the shop that delivered (J3). Once per request. Two "wrong part" flags hide the shop until an admin looks. */
export const POST = route<WithId>(async (request, { params }) => {
  const user = await engineer();
  const { id } = await params;
  const { stars, wrongPart } = Rating.parse(await body(request));
  const r = found(await db().from("requests").select("status, accepted_seller_id").eq("id", id).eq("factory_id", user.factoryId).maybeSingle(), "This request");
  if (r.status !== "delivered" || !r.accepted_seller_id) throw new HttpError(409, "NOT_DELIVERED", "Rate the shop after the part has arrived");
  const { error } = await db().from("ratings").insert({ request_id: id, seller_id: r.accepted_seller_id, stars, wrong_part: wrongPart });
  if (error?.code === "23505") throw new HttpError(409, "ALREADY_RATED", "This request is already rated");
  ok({ data: null, error });
  await logEvent("request_rated", user.id, { request_id: id, stars, wrong_part: wrongPart });
});
