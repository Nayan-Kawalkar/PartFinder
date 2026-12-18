import { route, type WithId } from "../../../../lib/http";
import { signedIn } from "../../../../lib/session";
import { db, found } from "../../../../lib/supabase";

/** The result of a scan, for the confirm page. */
export const GET = route<WithId>(async (_, { params }) => {
  const user = await signedIn();
  return found(await db().from("scans").select("result").eq("id", (await params).id).eq("user_id", user.id).maybeSingle(), "This photo").result;
});
