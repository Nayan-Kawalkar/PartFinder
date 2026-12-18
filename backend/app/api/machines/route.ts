import { route } from "../../../lib/http";
import { MACHINE, toMachine, type MachineRow } from "../../../lib/rows";
import { engineer } from "../../../lib/session";
import { db, ok } from "../../../lib/supabase";

export const GET = route(async () => {
  const { data, error } = await db().from("machines").select(MACHINE).eq("factory_id", (await engineer()).factoryId).order("created_at").order("id");
  return ok({ data: data as unknown as MachineRow[], error }).map(toMachine);
});
