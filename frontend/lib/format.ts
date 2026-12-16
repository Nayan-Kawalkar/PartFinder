import { t, type MessageKey } from "./i18n";
import type { Part } from "./types";

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const km = (m: number) => `${(m / 1000).toFixed(1)} km`;

/** BR-8: elapsed hours x cost per hour, rounded to the nearest 10 rupees. */
export const moneyLost = (ms: number, perHour: number) => Math.round(((ms / 3_600_000) * perHour) / 10) * 10;

/** BR-9: never negative. */
export const moneySaved = (ms: number, perHour: number, typicalHours: number) =>
  Math.max(0, Math.round(((typicalHours - ms / 3_600_000) * perHour) / 10) * 10);

export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

export function duration(ms: number) {
  const min = Math.max(1, Math.round(ms / 60_000));
  return min < 60 ? t("time.min", { n: min }) : t("time.hourMin", { h: Math.floor(min / 60), m: min % 60 });
}

export function ago(iso: string, now = Date.now()) {
  const min = Math.floor((now - Date.parse(iso)) / 60_000);
  if (min < 1) return t("time.now");
  if (min < 60) return t("time.minAgo", { n: min });
  if (min < 1440) return t("time.hourAgo", { n: Math.floor(min / 60) });
  const days = Math.floor(min / 1440);
  return days === 1 ? t("time.yesterday") : t("time.dayAgo", { n: days });
}

export const day = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

/** BR-10 */
export const isStale = (iso: string) => Date.now() - Date.parse(iso) > 7 * 86_400_000;

export const partTitle = (p: Pick<Part, "brand" | "partNumber">) => `${p.brand} ${p.partNumber}`;
export const specLabel = (key: string) => t(`spec.${key}` as MessageKey);
export function specValue(key: string, v: string | number) {
  const unit = key.endsWith("_mm") ? " mm" : key.endsWith("_ka") ? " kA" : key.endsWith("_kn") ? " kN" : key.endsWith("_a") ? " A" : "";
  return `${v}${unit}`;
}

const digits = (phone: string) => phone.replace(/\D/g, "");
export const telLink = (phone: string) => `tel:+${digits(phone)}`;
export const whatsappLink = (phone: string, text: string) => `https://wa.me/${digits(phone)}?text=${encodeURIComponent(text)}`;
export const directionsLink = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
