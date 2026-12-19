import type { Condition, ImportRow } from "@/lib/types";
import type { Keyboard } from "./api";

// Telegram texts and buttons (APP_SPEC section 8). Plain text, no HTML, so nothing a factory types can change the layout.
// Nothing here talks to Telegram or the database, so tests/telegram.test.ts checks it directly.

export const ETAS = [15, 30, 60, 120] as const;
export type Eta = (typeof ETAS)[number];
const MAX_PRICE = 10_000_000;

interface PartText { brand: string; partNumber: string; name: string }
export interface Alert {
  kind: "listed" | "ask";
  part: PartText | null; // null: not in the catalogue, the engineer described it
  offered: PartText | null; // what this shop listed, when it is a safe replacement
  description: string | null;
  allowSubstitutes: boolean;
  area: string;
  distanceM: number;
  stoppedMinutes: number;
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const km = (m: number) => `${(m / 1000).toFixed(1)} km`;
const etaLabel = (eta: Eta) => (eta < 60 ? `${eta} min` : eta === 60 ? "1 hour" : "2 hours");
const partLine = (p: PartText | null, description: string | null) =>
  p ? `${p.brand} ${p.partNumber}` : `"${(description ?? "Unknown part").slice(0, 80)}"`;

export function alertText(a: Alert): string {
  const part = a.part ? `Part: ${a.part.brand} ${a.part.partNumber} — ${a.part.name}` : `Part: not in our list. The engineer wrote: "${(a.description ?? "").slice(0, 300)}"`;
  return [
    a.kind === "ask" ? "🔎 DO YOU HAVE THIS PART?" : "🚨 URGENT PART REQUEST",
    part,
    a.offered && `You listed: ${a.offered.brand} ${a.offered.partNumber} (equivalent part)`,
    a.part ? (a.allowSubstitutes ? "Equivalent parts OK" : "Exact part only") : "Open PartFinder to see the photo.",
    `Factory area: ${a.area} · ${km(a.distanceM)} from you`,
    `Machine stopped ${a.stoppedMinutes} min ago`,
  ].filter(Boolean).join("\n");
}

/** An "Open in PartFinder" button, only when the app has a public https address (Telegram refuses others). */
const openApp = (): Keyboard => {
  const app = process.env.APP_URL;
  return app?.startsWith("https://") ? [[{ text: "Open in PartFinder", url: `${app.replace(/\/$/, "")}/dashboard` }]] : [];
};

export const alertButtons = (id: string, kind: Alert["kind"]): Keyboard => [
  [{ text: kind === "ask" ? "✅ I have it" : "✅ Accept", callback_data: `a:${id}` }, { text: kind === "ask" ? "❌ No" : "❌ Decline", callback_data: `d:${id}` }],
  ...openApp(),
];

const back = (id: string) => [{ text: "« Back", callback_data: `b:${id}` }];

export const etaStep = (alert: string, id: string, price: number) => ({
  text: `${alert}\n\nHow soon can you deliver?\nPrice: ${rupees(price)} incl. GST`,
  buttons: [ETAS.map((eta) => ({ text: etaLabel(eta), callback_data: `e:${id}:${eta}:${price}` })), [{ text: "✏️ Change price", callback_data: `p:${id}` }], back(id)],
});

export const priceStep = (alert: string, id: string) => ({
  text: `${alert}\n\nSend your price in rupees, incl. GST. For example: 290`,
  buttons: [back(id)],
});

export const fulfilStep = (alert: string, id: string, eta: Eta, price: number) => ({
  text: `${alert}\n\n${rupees(price)} · in ${etaLabel(eta)}\nHow will the part reach the factory?`,
  buttons: [[{ text: "🚚 We deliver", callback_data: `f:${id}:${eta}:${price}:d` }, { text: "🏪 Ready for pickup", callback_data: `f:${id}:${eta}:${price}:p` }], back(id)],
});

export interface Delivery { factoryName: string; address: string; contactName: string; phone: string; lat: number; lng: number }
export function winnerText(part: PartText | null, description: string | null, price: number, eta: number, fulfilment: "deliver" | "pickup", d: Delivery): string {
  return [
    "✅ Order confirmed!",
    `Part: ${partLine(part, description)} · ${rupees(price)} · in ${etaLabel(ETAS.includes(eta as Eta) ? (eta as Eta) : 30)}`,
    fulfilment === "deliver" ? `Deliver to: ${d.factoryName}, ${d.address}` : `The factory collects it from your shop.\nFactory: ${d.factoryName}, ${d.address}`,
    `Contact: ${d.contactName} ${d.phone}`,
    `Map: https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}`,
    "Please update your stock after delivery.",
  ].join("\n");
}

export const closedText = (part: PartText | null, description: string | null, why: "taken" | "cancelled" | "expired" | "declined") =>
  why === "cancelled"
    ? `❌ Request for ${part?.partNumber ?? partLine(part, description)} was cancelled by the factory.`
    : `${partLine(part, description)}\n${{
      taken: "⏱️ Already taken by another seller. Thanks for responding quickly!",
      expired: "⌛ This request has closed: nobody accepted within 30 minutes.",
      declined: "❌ You declined this request.",
    }[why]}`;

// ---------- Button taps ----------

export type Tap =
  | { do: "accept" | "decline" | "price" | "back"; id: string }
  | { do: "eta"; id: string; eta: Eta; price: number }
  | { do: "confirm"; id: string; eta: Eta; price: number; fulfilment: "deliver" | "pickup" }
  | { do: "save" }
  | { do: "discard" };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const SIMPLE = { a: "accept", d: "decline", p: "price", b: "back" } as const;

/** Reads a button's data. Null for anything we did not make: a tap is never trusted beyond its shape. */
export function readTap(data: string | undefined): Tap | null {
  if (!data) return null;
  if (data === "s:save") return { do: "save" };
  if (data === "s:cancel") return { do: "discard" };
  const m = data.match(new RegExp(`^([adpbef]):(${UUID})(?::(\\d{1,3}):(\\d{1,8}))?(?::([dp]))?$`));
  if (!m) return null;
  const [, letter, id, etaText, priceText, how] = m;
  if (letter in SIMPLE) return etaText ? null : { do: SIMPLE[letter as keyof typeof SIMPLE], id };
  const eta = Number(etaText) as Eta;
  const price = Number(priceText);
  if (!ETAS.includes(eta) || !(price >= 1 && price <= MAX_PRICE)) return null;
  if (letter === "e") return how ? null : { do: "eta", id, eta, price };
  return how ? { do: "confirm", id, eta, price, fulfilment: how === "d" ? "deliver" : "pickup" } : null;
}

/** A price typed after "Change price": digits, with or without ₹, Rs or commas. */
export function readPrice(text: string): number | null {
  const m = text.trim().match(/^(?:₹|rs\.?|inr)?\s*(\d[\d,]*)(?:\.\d{1,2})?\s*(?:₹|rs\.?|\/-)?$/i);
  const n = m ? Number(m[1].replace(/,/g, "")) : NaN;
  return n >= 1 && n <= MAX_PRICE ? n : null;
}

// ---------- Stock by text (I3) ----------

export interface StockLine { text: string; qty: number | null; price: number | null; condition: Condition | null }

/**
 * Reads lines such as "6205 2RS x12 @180" or "SKF 6206 - 4 pcs - Rs 290". One line per part.
 * Null when no line has a quantity or a price, so a plain chat message is not mistaken for stock.
 */
export function readStockText(text: string): StockLine[] | null {
  const lines = text.split(/\r?\n|;/).map((l) => l.trim()).filter(Boolean).slice(0, 50).map((line): StockLine => {
    let rest = ` ${line} `;
    const take = (re: RegExp) => {
      const m = rest.match(re);
      if (!m) return null;
      rest = rest.replace(m[0], " ");
      return Number(m[1].replace(/,/g, ""));
    };
    // Quantity first, so "6205 RS 12 pcs" is 12 pieces and not a price of ₹12.
    const qty = take(/\s[x×*]\s*(\d{1,6})\b/i) ?? take(/\b(?:qty|quantity)\s*[:=]?\s*(\d{1,6})\b/i) ?? take(/\b(\d{1,6})\s*(?:pcs|pc|nos|no\.?|units?|pieces?)(?=\W|$)/i);
    const price = take(/(?:@|₹|\brs\.?|\binr)\s*(\d[\d,]*)/i);
    const condition = /\b(used|old|purana)\b/i.test(rest) ? "used" : /\brefurb/i.test(rest) ? "refurbished" : null;
    return { text: rest.replace(/\s[-–,]\s/g, " ").replace(/\s+/g, " ").trim(), qty, price, condition };
  });
  const stock = lines.filter((l) => l.text && (l.qty !== null || l.price !== null));
  return stock.length ? stock : null;
}

const MARK = { matched: "✅", check: "⚠️", unknown: "❓" } as const;
/** The rows read from a text or a photo, before "Save all". Long lists are cut to stay inside Telegram's message size. */
export function stockPreview(rows: ImportRow[], from: "text" | "photo"): string {
  const shown = rows.slice(0, 25).map((r) => {
    const name = r.part ? `${r.part.brand} ${r.part.partNumber}` : r.raw.slice(0, 60);
    const facts = [r.qty !== null ? `${r.qty} pcs` : "no quantity", r.price !== null ? rupees(r.price) : null, r.condition !== "new" ? r.condition : null].filter(Boolean).join(" · ");
    return `${MARK[r.status]} ${name} — ${facts}`;
  });
  return [
    `I read ${rows.length} ${rows.length === 1 ? "line" : "lines"} from your ${from}:`,
    ...shown,
    rows.length > shown.length ? `…and ${rows.length - shown.length} more.` : null,
    "",
    "✅ found in our list  ⚠️ please check  ❓ not in our list, kept as text",
    "Save them to your stock? To change a row, use Import in PartFinder instead.",
  ].filter((l) => l !== null).join("\n");
}

export const STOCK_BUTTONS: Keyboard = [[{ text: "💾 Save all", callback_data: "s:save" }, { text: "✖️ Cancel", callback_data: "s:cancel" }]];

// ---------- Chat texts ----------

const HOW_TO_ADD = "You can also add stock here: send a line like\n6205 2RS x12 @180\n(part, quantity, price), one part per line, or a photo of a stock book page.";
export const TEXT = {
  connected: (shop: string) => `✅ Connected! Urgent part requests for ${shop} will come here.\n\n${HOW_TO_ADD}`,
  hello: "Hi! This is the PartFinder bot. To get urgent part requests here, open PartFinder → Shop → Connect Telegram.",
  linkExpired: "This link has expired or was already used. Open PartFinder → Shop → Connect Telegram to get a new one.",
  help: (shop: string) => `This chat gets urgent part requests for ${shop}. Tap Accept to take one: the first shop to accept gets the order.\n\n${HOW_TO_ADD}\n\nSend /stop to turn alerts off.`,
  stopped: (shop: string) => `Alerts are off for ${shop}. To turn them on again, open PartFinder → Shop → Connect Telegram.`,
  notUnderstood: `I did not understand that. ${HOW_TO_ADD}`,
  badPrice: "Send just the price in rupees, for example 290.",
  reading: "Reading your photo…",
  saved: (n: number) => `💾 Saved ${n} ${n === 1 ? "row" : "rows"} to your stock.`,
  discarded: "OK, nothing was saved.",
  stale: "This list is too old. Send it again.",
  closed: "This request is closed.",
  photoProblem: (code: string) => ({
    TOO_FAST: "Too many photos this minute. Wait a minute and send it again.",
    AI_BUSY: "The reader is busy. Send the photo again in a minute.",
    AI_LIMIT: "Photo reading is used up for today. Use Import in PartFinder, or type the lines here.",
    AI_NOT_SET_UP: "Photo reading is not set up on this server. Type the lines here instead.",
    BAD_IMAGE: "I could not read any stock lines. Take the whole page, straight on, in good light.",
    IMAGE_TOO_LARGE: "That photo is too large. Send it as a normal photo, not as a file.",
  } as Record<string, string>)[code] ?? "I could not read that photo. Try again, or type the lines here.",
};
