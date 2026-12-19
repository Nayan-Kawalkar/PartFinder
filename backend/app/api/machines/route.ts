import { route } from "../../../lib/http";
import { machineInput, saveMachine } from "../../../lib/machines";
import { MACHINE, toMachine, type MachineRow } from "../../../lib/rows";
import { engineer } from "../../../lib/session";
import { db, ok } from "../../../lib/supabase";

export const GET = route(async () => {
  const { data, error } = await db().from("machines").select(MACHINE).eq("factory_id", (await engineer()).factoryId).eq("archived", false).order("created_at").order("id");
  return ok({ data: data as unknown as MachineRow[], error }).map(toMachine);
});

/** Adds a machine and its parts list (F1). */
export const POST = route(async (request) => {
  const { factoryId } = await engineer();
  return { id: await saveMachine(factoryId, null, await machineInput(request)) };
});
