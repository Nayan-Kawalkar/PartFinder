import { notFound, route, type WithId } from "../../../../lib/http";
import { MACHINE, toMachine, type MachineRow } from "../../../../lib/rows";
import { uuid } from "../../../../lib/schemas";
import { engineer } from "../../../../lib/session";
import { db, found, ok } from "../../../../lib/supabase";
import { machineInput, saveMachine } from "../../../../lib/machines";

const idOf = async (params: WithId["params"]) => {
  const parsed = uuid.safeParse((await params).id);
  if (!parsed.success) throw notFound("This machine");
  return parsed.data;
};

export const GET = route<WithId>(async (_, { params }) => {
  const { factoryId } = await engineer();
  const { data, error } = await db().from("machines").select(MACHINE).eq("factory_id", factoryId).eq("id", await idOf(params)).eq("archived", false).maybeSingle();
  return toMachine(found({ data: data as unknown as MachineRow | null, error }, "This machine"));
});

/** Changes the details and replaces the parts list. */
export const PATCH = route<WithId>(async (request, { params }) => {
  const { factoryId } = await engineer();
  if (!(await saveMachine(factoryId, await idOf(params), await machineInput(request)))) throw notFound("This machine");
});

/** Hidden, not removed, so past requests keep the machine's name. Its QR sticker stops working. */
export const DELETE = route<WithId>(async (_, { params }) => {
  const { factoryId } = await engineer();
  const gone = ok(await db().from("machines").update({ archived: true }).eq("id", await idOf(params)).eq("factory_id", factoryId).eq("archived", false).select("id"));
  if (!gone?.length) throw notFound("This machine");
});
