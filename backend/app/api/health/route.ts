import { db } from "../../../lib/supabase";
import { telegramMode } from "../../../lib/telegram/api";

export const dynamic = "force-dynamic";

/** Open /api/health to see what is set up. It never shows a key. */
export async function GET() {
  // Asks for a row, not only a count: for a missing table, a count alone comes back empty instead of as an error.
  const parts = await (async () => db().from("parts").select("id", { count: "exact" }).limit(1))().catch(() => null);
  return Response.json({
    ok: true, aiReady: Boolean(process.env.GEMINI_API_KEY),
    databaseReady: typeof parts?.count === "number" && !parts.error, parts: parts?.count ?? 0, demoLogin: Boolean(process.env.DEMO_PASSWORD), telegram: telegramMode(),
  });
}
