import { route, type WithId } from "../../../../lib/http";
import { MACHINE, toMachine, type MachineRow } from "../../../../lib/rows";
import { engineer } from "../../../../lib/session";
import { db, found } from "../../../../lib/supabase";

export const GET = route<WithId>(async (_, { params }) => {
  const { factoryId } = await engineer();
  const { data, error } = await db().from("machines").select(MACHINE).eq("factory_id", factoryId).eq("id", (await params).id).maybeSingle();
  return toMachine(found({ data: data as unknown as MachineRow | null, error }, "This machine"));
});
