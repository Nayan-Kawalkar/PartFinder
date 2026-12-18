import { route } from "../../../../lib/http";
import { auth } from "../../../../lib/supabase";

/** This device only. The demo account is shared, so signing out must not sign out everyone else. */
export const POST = route(async () => {
  await (await auth()).signOut({ scope: "local" });
});
