import { db, ok } from "../lib/supabase";
import type { Memory } from "./identify";

/** Readings and the daily count in the database, so both survive a restart and are shared by every running server. */
export const inDatabase: Memory = {
  get: async (key) => ok(await db().from("ai_cache").select("result").eq("image_hash", key).maybeSingle())?.result ?? null,
  set: async (key, result) => void ok(await db().from("ai_cache").upsert({ image_hash: key, result })),
  count: async (max) => ok(await db().rpc("count_ai_call", { p_max: max })),
};
