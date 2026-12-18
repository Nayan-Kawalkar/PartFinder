import { body, route } from "../../../lib/http";
import { fromFactory } from "../../../lib/rows";
import { NewProfile } from "../../../lib/schemas";
import { signedIn } from "../../../lib/session";
import { db, ok } from "../../../lib/supabase";

/** First-time setup, or adding the second side. New shops start unverified. */
export const POST = route(async (request) => {
  const user = await signedIn();
  const input = NewProfile.parse(await body(request));
  ok(input.role === "engineer"
    ? await db().rpc("create_factory", { p_user: user.id, p: fromFactory(input.factory) })
    : await db().rpc("create_seller", { p_user: user.id, p: input.seller }));
});
