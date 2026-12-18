import { route, type WithId } from "../../../../lib/http";
import { REQUEST, toRequest, type RequestRow } from "../../../../lib/rows";
import { engineer } from "../../../../lib/session";
import { db, found } from "../../../../lib/supabase";

export const GET = route<WithId>(async (_, { params }) => {
  const { factoryId } = await engineer();
  const { data, error } = await db().from("requests").select(REQUEST).eq("factory_id", factoryId).eq("id", (await params).id).maybeSingle();
  return toRequest(found({ data: data as unknown as RequestRow | null, error }, "This request"));
});
