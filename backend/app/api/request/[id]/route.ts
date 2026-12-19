import { route, type WithId } from "../../../../lib/http";
import { REQUEST, toRequest, type RequestRow } from "../../../../lib/rows";
import { engineer } from "../../../../lib/session";
import { db, found } from "../../../../lib/supabase";
import { sendDueWaves } from "../../../../lib/waves";

export const GET = route<WithId>(async (_, { params }) => {
  const { factoryId } = await engineer();
  const { id } = await params;
  const read = async () => {
    const { data, error } = await db().from("requests").select(REQUEST).eq("factory_id", factoryId).eq("id", id).maybeSingle();
    return found({ data: data as unknown as RequestRow | null, error }, "This request");
  };
  const row = await read();
  return toRequest((await sendDueWaves([row], factoryId)) ? await read() : row);
});
