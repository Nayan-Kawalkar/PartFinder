import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { PartRequest } from "@/lib/types";
import { requestsCsv } from "../../frontend/lib/csv";
import { previewLines, previewTable } from "../../frontend/lib/stock-sheet";
import { demoCatalogue } from "../ai/catalogue";
import { previewStockSheet, readTable } from "../ai/sheet";

const xlsx = readFileSync(new URL("./fixtures/messy-stock.xlsx", import.meta.url));

test("an Excel file is read as rows of text, numbers included", async () => {
  const table = await readTable(xlsx);
  assert.deepEqual(table[0], ["Saman", "Company", "Kitna", "Bhav", "Kaisa hai", "Rack"]);
  assert.deepEqual(table[1], ["Bearing 6205 2RS", "SKF", "12", "180", "naya", "R2"]);
  assert.equal(table.length, 7);
});

test("CSV still works, and the old .xls format is refused with a clear code", async () => {
  assert.deepEqual(await readTable(Buffer.from("Item,Qty\nBearing 6205,3\n")), [["Item", "Qty"], ["Bearing 6205", "3"]]);
  await assert.rejects(readTable(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0])), { code: "OLD_EXCEL" });
});

test("without the AI, headings the rules cannot read fall back to their guess, and the person can still map the columns", async () => {
  delete process.env.GEMINI_API_KEY;
  const parts = await demoCatalogue();
  const guessed = await previewStockSheet(xlsx, "new", parts);
  assert.equal(guessed.aiColumns, false);
  assert.deepEqual(guessed.mapping, ["ignore", "brand", "ignore", "ignore", "ignore", "ignore"]);

  const mapped = await previewStockSheet(xlsx, "new", parts, ["name", "brand", "qty", "price", "condition", "ignore"]);
  const bearing = mapped.rows[0];
  assert.deepEqual([bearing.part?.id, bearing.status, bearing.qty, bearing.price, bearing.condition], ["p-6205-skf", "matched", 12, 180, "new"]);
  assert.equal(mapped.rows.find((r) => r.raw.includes("LC1D25"))?.condition, "used");
  assert.equal(mapped.rows.find((r) => r.raw.includes("Coupling"))?.status, "unknown", "kept as text, never dropped (BR-18)");
});

test("lines read from a register photo become the same review rows, with bad numbers left empty", async () => {
  const parts = await demoCatalogue();
  const p = previewLines([
    { text: "SKF 6205-2RS", qty: 12, price: 180, condition: null },
    { text: "Fenner B-52 belt", qty: -1, price: 0, condition: "used" },
    { text: "  ", qty: 1, price: 1, condition: null },
  ], "new", parts);
  assert.equal(p.source, "photo");
  assert.deepEqual(p.rows.map((r) => [r.part?.id ?? null, r.qty, r.price, r.condition]), [["p-6205-skf", 12, 180, "new"], ["p-b52-fenner", null, null, "used"]]);
  assert.deepEqual(previewTable([["Item", "Qty"]], "new", parts).rows, []);
});

test("the CSV export quotes text, stops formulas, and opens with Hindi and the rupee sign intact", () => {
  const row = {
    id: "1", part: null, description: '=HYPERLINK("x"), "round" part', photoUrl: null, machineId: null, machineName: "Line, 2", allowSubstitutes: true, radiusM: 5000,
    status: "delivered", acceptedSellerId: "s", breakdownStartedAt: "2026-12-19T04:00:00Z", createdAt: "2026-12-19T04:05:00Z", acceptedAt: null, resolvedAt: "2026-12-19T05:00:00Z",
    responses: [{ sellerId: "s", name: "शर्मा Bearings", price: 180, condition: "new", etaMinutes: 30, fulfilment: "deliver", offeredPart: null }], rating: { stars: 4, wrongPart: false },
  } as unknown as PartRequest;
  const [bom, ...rest] = requestsCsv([row]);
  assert.equal(bom, "\uFEFF");
  const [, line] = rest.join("").split("\r\n");
  assert.equal(line, `2026-12-19 09:35,"'=HYPERLINK(""x""), ""round"" part",,"Line, 2",Received,शर्मा Bearings,180,new,30,deliver,60,4,no`);
});
