import { createHash } from "node:crypto";
import type { ImportRow } from "@/lib/types";
import { previewLines } from "../../../frontend/lib/stock-sheet";
import { loadCatalogue } from "../../ai/catalogue";
import { AiError } from "../../ai/errors";
import { MAX_BYTES } from "../../ai/identify";
import { countPhoto } from "../../ai/memory";
import { previewRegisterPhoto } from "../../ai/sheet";
import { acceptRequest, declineRequest } from "../answers";
import { logEvent } from "../events";
import { saveStockRows, type StockRowToSave } from "../inventory";
import { statusOf } from "../rows";
import { db, ok } from "../supabase";
import { answerTap, downloadFile, edit, send, tg, TelegramError } from "./api";
import { alertOf, answerOf, forgetChat, syncMessages } from "./alerts";
import { alertButtons, alertText, etaStep, fulfilStep, priceStep, readPrice, readStockText, readTap, STOCK_BUTTONS, stockPreview, TEXT } from "./messages";

// Everything a person does in the bot chat: /start with a one-time link, button taps on alerts, prices and stock lines.
// Telegram sends it to /api/telegram (or `npm run telegram:poll` passes it on). Only private chats are answered.

interface Chat { id: number; type: string }
interface Message { message_id: number; chat: Chat; text?: string; caption?: string; photo?: { file_id: string; file_size?: number }[]; document?: { file_id: string; mime_type?: string; file_size?: number } }
export interface Update {
  update_id: number;
  message?: Message;
  callback_query?: { id: string; data?: string; message?: { message_id: number; chat: Chat } };
  my_chat_member?: { chat: Chat; new_chat_member: { status: string } };
}

export const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");

const shopOf = async (chatId: number): Promise<{ id: string; name: string } | null> =>
  ok(await db().from("sellers").select("id, name").eq("telegram_chat_id", chatId).maybeSingle());

/** The login of the shop, for the event log and the photo limit. */
const loginOf = async (sellerId: string): Promise<string | null> =>
  ok(await db().from("profiles").select("id").eq("seller_id", sellerId).limit(1).maybeSingle())?.id ?? null;

// ---------- What a chat is in the middle of ----------

type State = { step: "price"; request: string; messageId: number } | { step: "stock"; rows: StockRowToSave[] };
const STATE_MINUTES = 30;

async function stateOf(chatId: number): Promise<State | null> {
  const row = ok(await db().from("telegram_chats").select("state, updated_at").eq("chat_id", chatId).maybeSingle());
  return row && Date.now() - Date.parse(row.updated_at) < STATE_MINUTES * 60_000 ? (row.state as State) : null;
}
const setState = async (chatId: number, state: State) => { ok(await db().from("telegram_chats").upsert({ chat_id: chatId, state, updated_at: new Date().toISOString() })); };
const clearState = async (chatId: number) => { ok(await db().from("telegram_chats").delete().eq("chat_id", chatId)); };

/** Handles one update from Telegram, once: Telegram sends an update again when we answer slowly. */
export async function handleUpdate(u: Update) {
  if (!ok(await db().rpc("first_telegram_update", { p_update: u.update_id }))) return;
  if (u.callback_query) return onTap(u.callback_query);
  if (u.message?.chat.type === "private") return onMessage(u.message);
  // The person blocked the bot: no more alerts until the shop connects again.
  if (u.my_chat_member?.chat.type === "private" && u.my_chat_member.new_chat_member.status === "kicked") return forgetChat(u.my_chat_member.chat.id);
}

// ---------- Messages ----------

async function onMessage(m: Message) {
  const chat = m.chat.id;
  const text = (m.text ?? "").trim();
  const [command, param] = text.startsWith("/") ? [text.split(/\s+/)[0].toLowerCase().replace(/@.*$/, ""), text.split(/\s+/)[1]] : [null, null];

  if (command === "/start" && param) return link(chat, param);
  const shop = await shopOf(chat);
  if (!shop) return void (await send(chat, TEXT.hello));
  if (command === "/stop") {
    await forgetChat(chat);
    await clearState(chat);
    return void (await send(chat, TEXT.stopped(shop.name)));
  }
  if (command) return void (await send(chat, TEXT.help(shop.name)));

  const photo = m.photo?.at(-1)?.file_id ?? (m.document?.mime_type?.startsWith("image/") ? m.document.file_id : undefined);
  if (photo) return stockFromPhoto(chat, shop.id, photo);

  const state = await stateOf(chat);
  if (state?.step === "price" && text) return priceTyped(chat, shop.id, state, text);
  if (!text) return void (await send(chat, TEXT.notUnderstood));
  const lines = readStockText(text);
  if (!lines) return void (await send(chat, TEXT.notUnderstood));
  await showStock(chat, previewLines(lines, "new", await loadCatalogue()).rows, "text");
}

/** /start with the code from the "Connect Telegram" button (A4). */
async function link(chat: number, code: string) {
  const sellerId: string | null = /^[A-Za-z0-9_-]{16,64}$/.test(code) ? ok(await db().rpc("use_telegram_link", { p_code_hash: hashCode(code), p_chat: chat })) : null;
  if (!sellerId) return void (await send(chat, TEXT.linkExpired));
  const shop = ok(await db().from("sellers").select("name").eq("id", sellerId).single());
  await send(chat, TEXT.connected(shop.name));
  await logEvent("telegram_connected", await loginOf(sellerId), {});
}

async function priceTyped(chat: number, sellerId: string, state: Extract<State, { step: "price" }>, text: string) {
  const price = readPrice(text);
  if (!price) return void (await send(chat, TEXT.badPrice));
  await clearState(chat);
  const answer = await answerOf(state.request, sellerId);
  if (!answer) return;
  if (statusOf(answer.request) !== "open") return syncMessages(state.request);
  const step = etaStep(alertText(alertOf(answer)), state.request, price);
  await edit(chat, state.messageId, step.text, step.buttons);
}

// ---------- Stock by text or photo (E3, I3) ----------

async function showStock(chat: number, rows: ImportRow[], from: "text" | "photo") {
  if (!rows.length) return void (await send(chat, from === "photo" ? TEXT.photoProblem("BAD_IMAGE") : TEXT.notUnderstood));
  await setState(chat, { step: "stock", rows: rows.map((r) => ({ raw: r.raw, partId: r.part?.id ?? null, qty: r.qty, price: r.price, condition: r.condition })) });
  await send(chat, stockPreview(rows, from), STOCK_BUTTONS);
}

async function stockFromPhoto(chat: number, sellerId: string, fileId: string) {
  await send(chat, TEXT.reading);
  await tg("sendChatAction", { chat_id: chat, action: "typing" }).catch(() => undefined);
  try {
    const login = await loginOf(sellerId);
    if (login) await countPhoto(login);
    const preview = await previewRegisterPhoto(await downloadFile(fileId, MAX_BYTES), "new", await loadCatalogue());
    await showStock(chat, preview.rows, "photo");
  } catch (e) {
    if (e instanceof AiError) return void (await send(chat, TEXT.photoProblem(e.code)));
    if (e instanceof TelegramError && e.code === 413) return void (await send(chat, TEXT.photoProblem("IMAGE_TOO_LARGE")));
    throw e;
  }
}

// ---------- Button taps ----------

async function onTap(q: NonNullable<Update["callback_query"]>) {
  const chat = q.message?.chat.id;
  const messageId = q.message?.message_id;
  const tap = readTap(q.data);
  const shop = chat ? await shopOf(chat) : null;
  if (!chat || !messageId || !tap || !shop) return answerTap(q.id, shop || !chat ? undefined : "This chat is not connected to a shop.");

  if (tap.do === "save" || tap.do === "discard") {
    const state = await stateOf(chat);
    await clearState(chat);
    if (tap.do === "discard") return Promise.all([answerTap(q.id), edit(chat, messageId, TEXT.discarded)]);
    if (state?.step !== "stock") return Promise.all([answerTap(q.id), edit(chat, messageId, TEXT.stale)]);
    await saveStockRows(shop.id, state.rows);
    await logEvent("stock_imported", await loginOf(shop.id), { scope: "seller", via: "telegram", rows: state.rows.length, matched: state.rows.filter((r) => r.partId).length });
    return Promise.all([answerTap(q.id, TEXT.saved(state.rows.length)), edit(chat, messageId, TEXT.saved(state.rows.length))]);
  }

  const answer = await answerOf(tap.id, shop.id);
  if (!answer) return answerTap(q.id, TEXT.closed);
  const open = statusOf(answer.request) === "open" && (answer.status === "notified" || answer.status === "viewed");
  if (!open && tap.do !== "confirm") {
    await syncMessages(tap.id);
    return answerTap(q.id, TEXT.closed);
  }
  const alert = alertText(alertOf(answer));

  switch (tap.do) {
    case "decline":
      await declineRequest(tap.id, shop.id, await loginOf(shop.id));
      await syncMessages(tap.id);
      return answerTap(q.id);
    case "back":
      await clearState(chat);
      await edit(chat, messageId, alert, alertButtons(tap.id, answer.kind));
      return answerTap(q.id);
    case "accept":
      if (answer.price) {
        const step = etaStep(alert, tap.id, answer.price);
        await edit(chat, messageId, step.text, step.buttons);
        return answerTap(q.id);
      }
    // A shop that did not list the part has no price yet: ask for one first.
    // falls through
    case "price": {
      await setState(chat, { step: "price", request: tap.id, messageId });
      const step = priceStep(alert, tap.id);
      await edit(chat, messageId, step.text, step.buttons);
      return answerTap(q.id);
    }
    case "eta": {
      const step = fulfilStep(alert, tap.id, tap.eta, tap.price);
      await edit(chat, messageId, step.text, step.buttons);
      return answerTap(q.id);
    }
    case "confirm": {
      const won = await acceptRequest(tap.id, shop.id, await loginOf(shop.id), { price: tap.price, etaMinutes: tap.eta, fulfilment: tap.fulfilment, addToStock: false });
      await syncMessages(tap.id);
      return answerTap(q.id, won ? "✅ The order is yours." : "⏱️ Already taken by another seller.");
    }
  }
}
