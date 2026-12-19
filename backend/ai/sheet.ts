import { createHash } from "node:crypto";
import { readSheet } from "read-excel-file/node";
import type { Condition, ImportField, ImportPreview, Part } from "@/lib/types";
import { guessColumns, parseCsv, previewLines, previewTable, unclear } from "../../frontend/lib/stock-sheet";
import { HttpError } from "../lib/http";
import { AiError } from "./errors";
import { askAboutPhoto, askAboutText, MODEL } from "./gemini";
import { imageType } from "./identify";
import { remembered } from "./memory";
import { COLUMNS_PROMPT, COLUMNS_VERSION, REGISTER_PROMPT, REGISTER_VERSION } from "./prompts";
import { ColumnsSchema, RegisterSchema } from "./schema";

const hash = (...parts: (string | Buffer)[]) => parts.reduce((h, p) => h.update(p), createHash("sha256")).digest("hex");
const starts = (data: Buffer, bytes: number[]) => data.subarray(0, bytes.length).equals(Buffer.from(bytes));

/** Excel numbers and dates become text, the way a person would read them. */
function cellText(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return String(Math.round(v * 100) / 100);
  return typeof v === "string" ? v.trim() : "";
}

/** A stock sheet as rows of text: Excel (.xlsx) by its first bytes, anything else as CSV. */
export async function readTable(data: Buffer): Promise<string[][]> {
  if (starts(data, [0x50, 0x4b, 0x03, 0x04])) {
    const rows = await readSheet(data).catch(() => { throw new HttpError(400, "BAD_SHEET", "This Excel file could not be opened"); });
    return rows.slice(0, 1001).map((r) => r.map(cellText)).filter((r) => r.some(Boolean));
  }
  // The old .xls format is a different kind of file. Excel saves it as .xlsx in one step.
  if (starts(data, [0xd0, 0xcf, 0x11, 0xe0])) throw new HttpError(415, "OLD_EXCEL", "Save the sheet as .xlsx or CSV first");
  return parseCsv(data.toString("utf8"));
}

/** The AI's column mapping, or null when it cannot help. Then the fixed rules' guess is used, so an AI outage never stops an import. */
async function suggestColumns(table: string[][]): Promise<ImportField[] | null> {
  const [headers = [], ...body] = table;
  if (!headers.length || !process.env.GEMINI_API_KEY) return null;
  const text = JSON.stringify({ headers, rows: body.slice(0, 5) }).slice(0, 6000);
  try {
    const { columns } = await remembered(hash(COLUMNS_VERSION, MODEL, text), ColumnsSchema, () => askAboutText(COLUMNS_PROMPT, text, ColumnsSchema));
    return columns.length === headers.length ? columns : null;
  } catch (e) {
    console.warn(`[ai] columns not suggested: ${e instanceof Error ? e.message : "unknown"}`);
    return null;
  }
}

/** Reads a sheet and matches its rows (I1). Fixed rules first; the AI only when they cannot find what the item is or how many there are. */
export async function previewStockSheet(data: Buffer, fallback: Condition, parts: Part[], mapping?: ImportField[]): Promise<ImportPreview> {
  const table = await readTable(data);
  if (mapping) return previewTable(table, fallback, parts, mapping);
  const guess = guessColumns(table[0] ?? []);
  const ai = unclear(guess) ? await suggestColumns(table) : null;
  return { ...previewTable(table, fallback, parts, ai ?? guess), aiColumns: !!ai };
}

/** A photo of a stock register page, read into the same review table (I2). Nothing is saved until the person presses Import. */
export async function previewRegisterPhoto(data: Buffer, fallback: Condition, parts: Part[]): Promise<ImportPreview> {
  const mimeType = imageType(data);
  if (!mimeType) throw new AiError("BAD_IMAGE", "Send a JPEG, PNG or WebP photo");
  // A full page has many lines, so it gets more time than a part photo before the backup model is asked.
  const reading = await remembered(hash(REGISTER_VERSION, MODEL, data), RegisterSchema, () =>
    askAboutPhoto(REGISTER_PROMPT, { data, mimeType }, RegisterSchema, 12_000, "Read every stock line on this page.", 40_000));
  if (!reading.rows.length) throw new AiError("BAD_IMAGE", reading.image_quality === "no_stock_list" ? "There is no stock list in this photo" : "No stock lines could be read");
  return previewLines(reading.rows.slice(0, 200), fallback, parts);
}
