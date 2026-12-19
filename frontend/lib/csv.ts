import type { PartRequest } from "./types";

// The procurement export (J4). Shared by the demo data and the backend, so both give the same file.

const STATUS = { open: "Waiting", accepted: "On the way", delivered: "Received", expired: "No seller accepted", cancelled: "Cancelled" } as const;
const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** 2026-12-19 09:35 in India time (BR-14). This order also sorts correctly in a spreadsheet. */
function when(iso: string) {
  const p = Object.fromEntries(parts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

/** Quotes a cell, and stops a spreadsheet from running text that starts like a formula. */
function cell(v: string | number | null) {
  if (v === null) return "";
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) && typeof v === "string" ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function requestsCsv(requests: PartRequest[]): string {
  const head = ["Date (IST)", "Part", "Part number", "Machine", "Status", "Seller", "Price incl. GST (INR)", "Condition", "ETA (min)", "Delivery", "Downtime (min)", "Stars", "Wrong part"];
  const rows = requests.map((r) => {
    const s = r.responses.find((x) => x.sellerId === r.acceptedSellerId);
    const part = s?.offeredPart ?? r.part;
    const down = r.status === "delivered" && r.resolvedAt ? Math.round((Date.parse(r.resolvedAt) - Date.parse(r.breakdownStartedAt)) / 60_000) : null;
    return [
      when(r.createdAt), part ? `${part.brand} ${part.name}` : r.description, part?.partNumber ?? null, r.machineName, STATUS[r.status],
      s?.name ?? null, s?.price ?? null, s?.condition ?? null, s?.etaMinutes ?? null, s?.fulfilment ?? null, down, r.rating?.stars ?? null,
      r.rating ? (r.rating.wrongPart ? "yes" : "no") : null,
    ];
  });
  // The byte order mark makes Excel read the rupee sign and Hindi names correctly.
  return `\uFEFF${[head, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
