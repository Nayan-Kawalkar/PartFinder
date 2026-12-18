import { HttpError, route } from "../../../../lib/http";
import { auth } from "../../../../lib/supabase";
import { DEMO_EMAIL } from "../../../../lib/demo";

/** One shared account with a factory and a shop, so judges can try both sides. Off unless DEMO_PASSWORD is set. */
export const POST = route(async () => {
  const password = process.env.DEMO_PASSWORD;
  if (!password) throw new HttpError(404, "DEMO_OFF", "The demo account is switched off");
  const { error } = await (await auth()).signInWithPassword({ email: DEMO_EMAIL, password });
  if (error) throw new HttpError(503, "DEMO_FAILED", `${error.message}. Run npm run seed once to create the demo account.`);
});
