import { randomBytes } from "node:crypto";
import { HttpError, route } from "../../../../lib/http";
import { seller } from "../../../../lib/session";
import { db, ok } from "../../../../lib/supabase";
import { botUsername, send, telegramReady } from "../../../../lib/telegram/api";
import { hashCode } from "../../../../lib/telegram/bot";

const LINK_MINUTES = 15;

/** "Connect Telegram" (A4): a one-time link to the bot. Tapping Start in Telegram links the chat to this shop. */
export const POST = route(async () => {
  const { sellerId } = await seller();
  if (!telegramReady()) throw new HttpError(503, "TELEGRAM_OFF", "Telegram is not set up on this server");
  const code = randomBytes(18).toString("base64url"); // 24 characters, allowed in a t.me start link
  ok(await db().from("telegram_links").insert({ code_hash: hashCode(code), seller_id: sellerId, expires_at: new Date(Date.now() + LINK_MINUTES * 60_000).toISOString() }));
  return { url: `https://t.me/${await botUsername()}?start=${code}` };
});

/** "Disconnect": no more alerts in that chat. The chat is told, if it can still be reached. */
export const DELETE = route(async () => {
  const { sellerId } = await seller();
  const shop = ok(await db().from("sellers").select("name, telegram_chat_id").eq("id", sellerId).single());
  ok(await db().from("sellers").update({ telegram_chat_id: null, telegram_since: null }).eq("id", sellerId));
  if (shop.telegram_chat_id && telegramReady()) await send(shop.telegram_chat_id, `Alerts are off for ${shop.name}. Connect again from PartFinder → Shop.`).catch(() => undefined);
});
