import { badInput, body } from "./http";
import { MachineInput } from "./schemas";
import { partById } from "./stock";
import { db, ok } from "./supabase";

/** Checks the body, and that every part is in the catalogue. */
export async function machineInput(request: Request) {
  const input = MachineInput.parse(await body(request));
  await Promise.all(input.partIds.map((id) => partById(id).catch(() => { throw badInput(`Part ${id} is not in the catalogue`); })));
  return input;
}

/** Adds a machine (no id) or changes one, with its parts list. Null = the machine is not this factory's. */
export const saveMachine = async (factoryId: string, id: string | null, { partIds, ...details }: Awaited<ReturnType<typeof machineInput>>): Promise<string | null> =>
  ok(await db().rpc("save_machine", { p_factory: factoryId, p_id: id, p: details, p_parts: partIds }));
