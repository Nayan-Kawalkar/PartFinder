import type { Condition, ImportField, ImportPreview, ImportRow, Part } from "@/lib/types";

// Reads a stock sheet: guesses the columns and matches the rows by fixed rules. Shared by the demo data and the backend.
// The backend also reads Excel files, and asks the AI for the columns when these rules cannot tell (AI_ML.md section 7b).

/** Uppercase, strip punctuation, and treat O/0 and I/1 as the same character. */
export const normalize = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/I/g, "1");

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [[""]];
  let quoted = false;
  const src = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const row = rows[rows.length - 1];
    if (c === '"') {
      if (quoted && src[i + 1] === '"') {
        row[row.length - 1] += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) row.push("");
    else if (c === "\n" && !quoted) rows.push([""]);
    else row[row.length - 1] += c;
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

const HEADERS: [ImportField, RegExp][] = [
  ["partNumber", /part\s*(no|num|#)|code|sku/i],
  ["qty", /qty|quantity|sankhya|stock|nos|मात्रा|संख्या/i],
  ["price", /rate|price|\bdar\b|mrp|amount|दर|कीमत/i],
  ["condition", /condition|haalat|halat|हालत/i],
  ["brand", /make|brand|company/i],
  ["name", /name|item|maal|naam|desc|particular|नाम|माल/i],
];
const guess = (header: string): ImportField => HEADERS.find(([, re]) => re.test(header))?.[0] ?? "ignore";
export const guessColumns = (headers: string[]) => headers.map(guess);
/** True when the rules found no quantity, or nothing that says what the item is. Then the AI is asked. */
export const unclear = (mapping: ImportField[]) => !mapping.includes("qty") || !(mapping.includes("name") || mapping.includes("partNumber"));

const WORDS: Record<string, number> = { ek: 1, do: 2, teen: 3, char: 4, paanch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10, baara: 12, bees: 20 };
function toNumber(s: string): number | null {
  const word = WORDS[s.toLowerCase()];
  if (word) return word;
  const m = s.replace(/,/g, "").match(/\d+(\.\d+)?/);
  return m ? Math.round(Number(m[0])) : null;
}
const toCondition = (s: string, fallback: Condition): Condition =>
  /refurb|repair/i.test(s) ? "refurbished" : /used|old|purana/i.test(s) ? "used" : /new|naya/i.test(s) ? "new" : fallback;

export function matchText(text: string, parts: Part[]): { part: Part | null; status: ImportRow["status"] } {
  const hay = normalize(text);
  const hits = parts.filter((p) => hay.includes(normalize(p.partNumber)));
  const branded = hits.filter((p) => hay.includes(normalize(p.brand)));
  if (branded.length === 1) return { part: branded[0], status: "matched" };
  if (hits.length) return { part: hits[0], status: hits.length === 1 ? "matched" : "check" };
  // Partial number such as "LC1D25" or "35x52x7": suggest it, but ask the person to check.
  const loose = hay.replace(/X/g, "");
  const near = parts.find((p) => {
    const core = normalize(p.partNumber).replace(/^TC/, "").replace(/X/g, "").slice(0, 6);
    return core.length >= 5 && loose.includes(core);
  });
  return near ? { part: near, status: "check" } : { part: null, status: "unknown" };
}

export function previewTable(table: string[][], fallback: Condition, parts: Part[], mapping?: ImportField[]): ImportPreview {
  const [headers = [], ...body] = table;
  const map = mapping ?? guessColumns(headers);
  const pick = (row: string[], field: ImportField) => row.filter((_, i) => map[i] === field).join(" ").trim();
  const rows = body
    .slice(0, 1000)
    .map((row): ImportRow => {
      const raw = [pick(row, "brand"), pick(row, "name"), pick(row, "partNumber")].filter(Boolean).join(" ");
      return { raw, ...matchText(raw, parts), qty: toNumber(pick(row, "qty")), price: toNumber(pick(row, "price")), condition: toCondition(pick(row, "condition"), fallback) };
    })
    .filter((r) => r.raw);
  return { headers, samples: headers.map((_, i) => body.find((r) => r[i])?.[i] ?? ""), mapping: map, rows, source: "sheet" };
}

export const previewSheet = (text: string, fallback: Condition, parts: Part[], mapping?: ImportField[]) => previewTable(parseCsv(text), fallback, parts, mapping);

/** Lines read from a photo of a stock register (I2), as the same review table. There are no columns to map. */
export function previewLines(lines: { text: string; qty: number | null; price: number | null; condition: Condition | null }[], fallback: Condition, parts: Part[]): ImportPreview {
  const whole = (n: number | null, min: number) => (n === null || !Number.isFinite(n) || n < min ? null : Math.min(Math.round(n), 1_000_000));
  const rows = lines
    .map((l): ImportRow => ({ raw: l.text.trim().slice(0, 200), ...matchText(l.text, parts), qty: whole(l.qty, 0), price: whole(l.price, 1), condition: l.condition ?? fallback }))
    .filter((r) => r.raw);
  return { headers: [], samples: [], mapping: [], rows, source: "photo" };
}
