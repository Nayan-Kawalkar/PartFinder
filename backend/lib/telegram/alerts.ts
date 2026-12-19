import { after } from "next/server";
import { minutesSince } from "../events";
import { statusOf } from "../rows";
import { db, ok } from "../supabase";
import { edit, send, telegramReady } from "./api";
import { alertButtons, alertText, closedText, winnerText, type Alert, type Delivery } from "./messages";

// Alerts to shops (D2), and the later changes to those messages: won, taken, declined, cancelled or closed (D3).

interface PartBits { id: string; brand: string; part_number: string; name: string }
export interface AnswerRow {
  seller_id: string; kind: Alert["kind"]; wave: number; distance_m: number; price: number | null; status: string;
  eta_minutes: number | null; fulfilment: "deliver" | "pickup" | null; telegram_chat_id: number | null; telegram_message_id: number | null;
  offered: PartBits | null;
  seller: { telegram_chat_id: number | null };
  request: {
    id: string; status: "open" | "accepted" | "delivered" | "cancelled" | "expired"; created_at: string; accepted_seller_id: string | null;
    description: string | null; allow_substitutes: boolean; breakdown_started_at: string; part: PartBits | null;
    factory: { name: string; area: string; address: string; contact_name: string; phone: string; lat: number; lng: number };
  };
}

const ANSWER = `seller_id, kind, wave, distance_m, price, status, eta_minutes, fulfilment, telegram_chat_id, telegram_message_id,
  offered:parts!responses_offered_part_id_fkey(id, brand, part_number, name),
  seller:sellers!responses_seller_id_fkey(telegram_chat_id),
  request:requests!responses_request_id_fkey(id, status, created_at, accepted_seller_id, description, allow_substitutes, breakdown_started_at,
    part:parts!requests_part_id_fkey(id, brand, part_number, name),
    factory:factories!requests_factory_id_fkey(name, area, address, contact_name, phone, lat, lng))`;

const answers = async (requestId: string, sellerId?: string): Promise<AnswerRow[]> => {
  let query = db().from("responses").select(ANSWER).eq("request_id", requestId);
  if (sellerId) query = query.eq("seller_id", sellerId);
  const { data, error } = await query;
  return ok({ data: data as unknown as AnswerRow[], error });
};
/** One shop's answer to one request, or null when the shop was not alerted. */
export const answerOf = async (requestId: string, sellerId: string) => (await answers(requestId, sellerId))[0] ?? null;

const text = (p: PartBits | null) => p && { brand: p.brand, partNumber: p.part_number, name: p.name };

export function alertOf(a: AnswerRow): Alert {
  const { request: r } = a;
  return {
    kind: a.kind, part: text(r.part), offered: a.offered && a.offered.id !== r.part?.id ? text(a.offered) : null, description: r.description,
    allowSubstitutes: r.allow_substitutes, area: r.factory.area, distanceM: a.distance_m, stoppedMinutes: minutesSince(r.breakdown_started_at),
  };
}

/** The shop blocked the bot or deleted the chat: no more alerts until it connects again. */
export const forgetChat = async (chatId: number) => {
  ok(await db().from("sellers").update({ telegram_chat_id: null, telegram_since: null }).eq("telegram_chat_id", chatId));
};

/** Sends the alert of one wave to every alerted shop that has connected Telegram. Returns how many were sent. */
export async function sendAlerts(requestId: string, wave: 1 | 2): Promise<number> {
  if (!telegramReady()) return 0;
  const due = (await answers(requestId)).filter((a) => a.wave === wave && !a.telegram_message_id && a.seller.telegram_chat_id && a.status === "notified");
  const results = await Promise.allSettled(due.map(async (a) => {
    const chat = a.seller.telegram_chat_id!;
    const sent = await send(chat, alertText(alertOf(a)), alertButtons(requestId, a.kind));
    if (!sent) return forgetChat(chat).then(() => false);
    ok(await db().from("responses").update({ telegram_chat_id: chat, telegram_message_id: sent.message_id }).eq("request_id", requestId).eq("seller_id", a.seller_id));
    return true;
  }));
  results.forEach((r) => r.status === "rejected" && console.error("[telegram] alert not sent:", r.reason instanceof Error ? r.reason.message : r.reason));
  return results.filter((r) => r.status === "fulfilled" && r.value).length;
}

/** What one shop's message should say now. Null = leave the alert and its buttons as they are. */
export function messageNow(a: AnswerRow): string | null {
  const r = a.request;
  const status = statusOf(r);
  const part = text(r.part);
  if (status === "cancelled") return closedText(part, r.description, "cancelled");
  if ((status === "accepted" || status === "delivered") && r.accepted_seller_id === a.seller_id && a.price && a.fulfilment) {
    const d: Delivery = { factoryName: r.factory.name, address: r.factory.address, contactName: r.factory.contact_name, phone: r.factory.phone, lat: r.factory.lat, lng: r.factory.lng };
    return winnerText(text(a.offered) ?? part, r.description, a.price, a.eta_minutes ?? 30, a.fulfilment, d);
  }
  if (a.status === "declined") return closedText(part, r.description, "declined");
  if (status === "accepted" || status === "delivered") return closedText(part, r.description, "taken");
  if (status === "expired") return closedText(part, r.description, "expired");
  return null;
}

/** Brings every Telegram message of a request up to date. Safe to call often: an unchanged message is left alone. */
export async function syncMessages(requestId: string) {
  if (!telegramReady()) return;
  const sent = (await answers(requestId)).filter((a) => a.telegram_chat_id && a.telegram_message_id);
  await Promise.allSettled(sent.map(async (a) => {
    const now = messageNow(a);
    if (now) await edit(a.telegram_chat_id!, a.telegram_message_id!, now);
  }));
}

/** Runs Telegram work after the answer has gone back to the app, so a slow Telegram never slows the app. */
export function later(work: () => Promise<unknown>) {
  const run = () => work().catch((e) => console.error("[telegram]", e instanceof Error ? e.message : e));
  try {
    after(run);
  } catch {
    void run(); // outside a request, such as in a script
  }
}
