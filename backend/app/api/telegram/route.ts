import { timingSafeEqual } from "node:crypto";
import { telegramReady } from "../../../lib/telegram/api";
import { handleUpdate, type Update } from "../../../lib/telegram/bot";

export const maxDuration = 60; // reading a stock book photo takes a few seconds

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Telegram calls this for every message and button tap (webhook). Only Telegram knows the secret header,
 * which `npm run telegram:webhook` gave it. Always answers 200 once the update is read: Telegram would
 * otherwise send it again and again. Failures stay in the log.
 */
export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  if (!secret || !telegramReady() || !same(request.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) return new Response(null, { status: 401 });
  const update = (await request.json().catch(() => null)) as Update | null;
  if (typeof update?.update_id !== "number") return new Response(null, { status: 400 });
  try {
    await handleUpdate(update);
  } catch (e) {
    console.error("[telegram] update failed:", e instanceof Error ? e.message : e);
  }
  return new Response(null, { status: 200 });
}
