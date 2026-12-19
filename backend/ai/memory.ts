import type { z } from "zod";
import { db, ok } from "../lib/supabase";
import { AiError } from "./errors";
import type { Memory } from "./identify";

const DAILY_LIMIT = () => Number(process.env.AI_DAILY_LIMIT) || 200;
const PER_MINUTE = () => Number(process.env.AI_PER_MINUTE) || 10;

/** Readings and the daily count in the database, so both survive a restart and are shared by every running server. */
export const inDatabase: Memory = {
  get: async (key) => ok(await db().from("ai_cache").select("result").eq("image_hash", key).maybeSingle())?.result ?? null,
  set: async (key, result) => void ok(await db().from("ai_cache").upsert({ image_hash: key, result })),
  count: async (max) => ok(await db().rpc("count_ai_call", { p_max: max })),
};

/**
 * Any AI answer, kept in ai_cache under a key that names the task, so the same input is never sent twice.
 * A new answer counts against the daily limit. An old answer that no longer fits the schema is asked for again.
 */
export async function remembered<T>(key: string, schema: z.ZodType<T>, make: () => Promise<T>): Promise<T> {
  const old = schema.safeParse(ok(await db().from("ai_cache").select("result").eq("image_hash", key).maybeSingle())?.result);
  if (old.success) return old.data;
  if (!(await inDatabase.count(DAILY_LIMIT()))) throw new AiError("AI_LIMIT", "The daily AI limit is used up");
  const value = await make();
  ok(await db().from("ai_cache").upsert({ image_hash: key, result: value }));
  return value;
}

/** At most AI_PER_MINUTE photos a minute for one person (BACKEND.md section 8), so one phone cannot use up the day's limit. */
export async function countPhoto(userId: string) {
  if (!ok(await db().rpc("count_scan", { p_user: userId, p_max: PER_MINUTE() }))) throw new AiError("TOO_FAST", "Too many photos this minute");
}
