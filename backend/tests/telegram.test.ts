import assert from "node:assert/strict";
import { test } from "node:test";
import type { ImportRow } from "@/lib/types";
import {
  alertButtons, alertText, closedText, etaStep, fulfilStep, readPrice, readStockText, readTap, stockPreview, winnerText, type Alert, type Delivery,
} from "../lib/telegram/messages";

const ID = "0b7d4a2e-6c1f-4d3a-9e8b-1234567890ab";
const bearing = { brand: "SKF", partNumber: "6205-2RS", name: "Deep groove ball bearing" };
const alert: Alert = { kind: "listed", part: bearing, offered: null, description: null, allowSubstitutes: true, area: "Hingna MIDC", distanceM: 1234, stoppedMinutes: 12 };
const factory: Delivery = { factoryName: "Check Works", address: "Plot 5, Hingna", contactName: "Asha", phone: "+91 98765 43210", lat: 21.1, lng: 78.99 };
const allData = (rows: { callback_data?: string }[][]) => rows.flat().flatMap((b) => (b.callback_data ? [b.callback_data] : []));

test("the alert says what, where and since when, as in APP_SPEC section 8", () => {
  assert.equal(alertText(alert), [
    "🚨 URGENT PART REQUEST",
    "Part: SKF 6205-2RS — Deep groove ball bearing",
    "Equivalent parts OK",
    "Factory area: Hingna MIDC · 1.2 km from you",
    "Machine stopped 12 min ago",
  ].join("\n"));
  const ask = alertText({ ...alert, kind: "ask", allowSubstitutes: false, offered: { ...bearing, brand: "NTN" } });
  assert.match(ask, /^🔎 DO YOU HAVE THIS PART\?/);
  assert.match(ask, /You listed: NTN 6205-2RS \(equivalent part\)/);
  assert.match(ask, /Exact part only/);
  const unknown = alertText({ ...alert, part: null, description: "Black rubber coupling, 6 teeth" });
  assert.match(unknown, /not in our list\. The engineer wrote: "Black rubber coupling, 6 teeth"/);
  assert.match(unknown, /Open PartFinder to see the photo/);
});

test("every button fits Telegram's 64-byte limit and reads back the same", () => {
  const eta = etaStep("x", ID, 1_420_000);
  const fulfil = fulfilStep("x", ID, 120, 1_420_000);
  const data = [...allData(alertButtons(ID, "listed")), ...allData(eta.buttons), ...allData(fulfil.buttons)];
  for (const d of data) assert.ok(Buffer.byteLength(d) <= 64, d);
  assert.deepEqual(readTap(`a:${ID}`), { do: "accept", id: ID });
  assert.deepEqual(readTap(eta.buttons[0][1].callback_data), { do: "eta", id: ID, eta: 30, price: 1_420_000 });
  assert.deepEqual(readTap(fulfil.buttons[0][1].callback_data), { do: "confirm", id: ID, eta: 120, price: 1_420_000, fulfilment: "pickup" });
  assert.deepEqual(readTap("s:save"), { do: "save" });
  assert.match(eta.text, /Price: ₹14,20,000 incl\. GST/);
});

test("a tap that we did not make is ignored", () => {
  for (const junk of [undefined, "", "a:not-a-uuid", `a:${ID}:30:200`, `e:${ID}:45:200`, `e:${ID}:30:0`, `e:${ID}:30:200:d`, `f:${ID}:30:200`, `f:${ID}:30:200:x`, `z:${ID}`, "s:other", `a:${ID.toUpperCase()}`]) {
    assert.equal(readTap(junk), null, String(junk));
  }
});

test("the Open in PartFinder button appears only for an https address", () => {
  const before = process.env.APP_URL;
  process.env.APP_URL = "http://localhost:3001";
  assert.equal(alertButtons(ID, "listed").length, 1);
  process.env.APP_URL = "https://partfinder-app.vercel.app/";
  assert.deepEqual(alertButtons(ID, "ask")[1], [{ text: "Open in PartFinder", url: "https://partfinder-app.vercel.app/dashboard" }]);
  assert.deepEqual(alertButtons(ID, "ask")[0].map((b) => b.text), ["✅ I have it", "❌ No"]);
  process.env.APP_URL = before;
});

test("a typed price is read with or without ₹, Rs and commas", () => {
  assert.deepEqual(["290", "₹1,420", "Rs 350", "rs.350", "350/-", "499.50"].map(readPrice), [290, 1420, 350, 350, 350, 499]);
  assert.deepEqual(["abc", "0", "12 pcs", "₹", "99999999"].map(readPrice), [null, null, null, null, null]);
});

test("stock lines are read with their quantity and price, and chat is not mistaken for stock", () => {
  assert.deepEqual(readStockText("6205 2RS x12 @180"), [{ text: "6205 2RS", qty: 12, price: 180, condition: null }]);
  assert.deepEqual(readStockText("SKF 6206 - 4 pcs - Rs 290\nOil seal 35x52x7 qty 10 ₹95 used\n\nFenner B-52 x 6"), [
    { text: "SKF 6206", qty: 4, price: 290, condition: null },
    { text: "Oil seal 35x52x7 used", qty: 10, price: 95, condition: "used" },
    { text: "Fenner B-52", qty: 6, price: null, condition: null },
  ]);
  assert.deepEqual(readStockText("6205 RS 12 pcs")?.[0], { text: "6205 RS", qty: 12, price: null, condition: null }, "RS is not a price here");
  assert.equal(readStockText("hello, is anyone there?"), null);
  assert.equal(readStockText("6205"), null, "a part number alone has no quantity or price");
});

test("the stock preview marks each row and cuts long lists", () => {
  const row = (raw: string, status: ImportRow["status"], part: ImportRow["part"] = null): ImportRow => ({ raw, part, status, qty: 3, price: 100, condition: "new" });
  const part = { id: "p-6205-skf", name: "Bearing", category: "ball_bearing" as const, brand: "SKF", partNumber: "6205-2RS", specs: {}, imageUrl: null };
  const text = stockPreview([row("skf 6205", "matched", part), row("6206", "check", { ...part, partNumber: "6206-2RS" }), row("odd thing", "unknown")], "text");
  assert.match(text, /^I read 3 lines from your text:/);
  assert.match(text, /✅ SKF 6205-2RS — 3 pcs · ₹100/);
  assert.match(text, /⚠️ SKF 6206-2RS/);
  assert.match(text, /❓ odd thing/);
  const long = stockPreview(Array.from({ length: 40 }, (_, i) => row(`item ${i}`, "unknown")), "photo");
  assert.match(long, /…and 15 more\./);
  assert.ok(long.length < 4096, "longer than one Telegram message");
});

test("the winner learns where to go, and everyone else why the request closed", () => {
  const won = winnerText(bearing, null, 290, 30, "deliver", factory);
  assert.match(won, /^✅ Order confirmed!\nPart: SKF 6205-2RS · ₹290 · in 30 min\nDeliver to: Check Works, Plot 5, Hingna\nContact: Asha \+91 98765 43210/);
  assert.match(won, /destination=21\.1,78\.99/);
  assert.match(winnerText(bearing, null, 290, 60, "pickup", factory), /in 1 hour\nThe factory collects it from your shop\./);
  assert.equal(closedText(bearing, null, "cancelled"), "❌ Request for 6205-2RS was cancelled by the factory.");
  assert.equal(closedText(bearing, null, "taken"), "SKF 6205-2RS\n⏱️ Already taken by another seller. Thanks for responding quickly!");
  assert.match(closedText(null, "Coupling", "expired"), /^"Coupling"\n⌛/);
});
