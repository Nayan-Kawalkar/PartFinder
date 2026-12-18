import { redirect, route } from "../../../../lib/http";
import { auth } from "../../../../lib/supabase";
import { safeNext } from "../../../../../frontend/lib/session";

/** Is Google switched on in the Supabase dashboard? Without this check people would land on a page of raw JSON. */
async function googleIsOn() {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" } });
  return res.ok && (await res.json()).external?.google === true;
}

/** Sends the browser to Google. `callback` finishes the sign-in. */
export const GET = route(async (request) => {
  const next = safeNext(new URL(request.url).searchParams.get("next")) ?? "/";
  if (!(await googleIsOn().catch(() => false))) return redirect("/login?error=google");
  // The frontend passes /api on to this app, so its own address is in the forwarded headers.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "http";
  const { data, error } = await (await auth()).signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${proto}://${host}/api/auth/callback?next=${encodeURIComponent(next)}`, skipBrowserRedirect: true },
  });
  return redirect(error || !data.url ? "/login?error=1" : data.url);
});
