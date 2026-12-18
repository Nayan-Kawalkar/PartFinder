import { redirect, route } from "../../../../lib/http";
import { auth } from "../../../../lib/supabase";
import { safeNext } from "../../../../../frontend/lib/session";

/** Google sends people back here, with a code that becomes their session. */
export const GET = route(async (request) => {
  const query = new URL(request.url).searchParams;
  const code = query.get("code");
  const { error } = code ? await (await auth()).exchangeCodeForSession(code) : { error: true };
  return redirect(error ? "/login?error=1" : (safeNext(query.get("next")) ?? "/"));
});
