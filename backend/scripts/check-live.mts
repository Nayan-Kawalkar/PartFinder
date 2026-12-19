import { createServerClient } from "@supabase/ssr";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { FactoryStats, IdentifyResult, ImportPreview, IncomingRequest, InventoryItem, Machine, PartRequest, SearchResult, Session, ShortageArea } from "@/lib/types";
import { db, ok } from "../lib/supabase";
import { BLOCKED_CHAT, FAKE_BOT, FAKE_SECRET, startFakeTelegram } from "./fake-telegram";

// Tests the running backend with the real database: npm run dev, then npm run check:live in a second terminal.
// Uses four throw-away accounts in Mumbai, far from the demo shops, and deletes everything afterwards.

const API = process.env.API_URL ?? "http://127.0.0.1:4000";
const PART = "p-6205-skf";

/** A signed-in person. Returns a function that calls the API as them, with the same cookies a browser would send. */
async function person(name: string) {
  const email = `check-${randomUUID()}@partfinder.example`, password = randomUUID();
  ok(await db().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } }));
  const jar = new Map<string, string>();
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (list) => list.forEach((c) => jar.set(c.name, c.value)) },
  });
  ok(await client.auth.signInWithPassword({ email, password }));
  const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  return (path: string, method = "GET", body?: unknown) => call(path, method, body, cookie);
}

async function call(path: string, method = "GET", body?: unknown, cookie = "") {
  const form = body instanceof FormData;
  const res = await fetch(`${API}/api${path}`, { method, headers: { cookie, ...(body && !form ? { "Content-Type": "application/json" } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  return { status: res.status, code: res.ok || !text ? null : JSON.parse(text).error.code, json: <T,>() => JSON.parse(text) as T, text, type: res.headers.get("content-type") ?? "" };
}

const steps: [string, () => Promise<void>][] = [];
/** Thrown by a step that cannot run with how the backend was started. */
class Skip extends Error {}
const step = (name: string, run: () => Promise<void>) => steps.push([name, run]);

type Person = Awaited<ReturnType<typeof person>>;
let engineer: Person, rival: Person, shopA: Person, shopB: Person;
const place = (lat: number) => ({ area: "Andheri", address: "Plot 5, Andheri", phone: "+91 98765 43210", lat, lng: 72.87 });
const factory = (name: string) => ({ ...place(19.1), name, contactName: "Asha", downtimeCostPerHour: 6000, typicalWaitHours: 24 });
const stock = { qty: 5, price: 200, condition: "new", minKeep: 0, availableToOthers: true };
const send = (extra: object = {}) => engineer("/request", "POST", { partId: PART, allowSubstitutes: true, radiusM: 5000, breakdownStartedAt: new Date().toISOString(), ...extra });
const offer = { price: 190, etaMinutes: 30, fulfilment: "deliver", addToStock: false };
const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url)));
/** A request that `shop` wins and the engineer receives. */
async function delivered(shop: Person, extra: object = {}) {
  const { requestId } = (await send(extra)).json<{ requestId: string }>();
  assert.equal((await shop(`/request/${requestId}/accept`, "POST", offer)).json<{ won: boolean }>().won, true);
  assert.equal((await engineer(`/request/${requestId}/received`, "POST")).status, 204);
  return requestId;
}

step("nobody gets in without signing in", async () => {
  for (const path of ["/me", "/factory", "/seller", "/machines", "/request", "/seller/requests", "/inventory?scope=seller", `/search?partId=${PART}`, "/search?q=6205", `/photo/${randomUUID()}`, "/stats", "/stats/shortage", "/request/export", "/admin/shops", "/admin/stats"]) {
    assert.equal((await call(path)).status, 401, path);
  }
  assert.equal((await call("/request", "POST", {})).status, 401);
  for (const path of ["/machines", "/inventory/import/photo", `/request/${randomUUID()}/rate`, "/seller/telegram"]) assert.equal((await call(path, "POST", {})).status, 401, path);
  assert.equal((await call("/telegram", "POST", { update_id: 1 })).status, 401, "the Telegram webhook took a call without the secret");
});

step("new people set up a factory or a shop, and nobody can become an admin", async () => {
  [engineer, rival, shopA, shopB] = await Promise.all(["Engineer", "Rival", "Shop A", "Shop B"].map(person));
  assert.deepEqual((await engineer("/me")).json<Session>().factoryId, null);
  assert.equal((await engineer("/factory")).code, "WRONG_SIDE");
  assert.equal((await engineer("/profile", "POST", { role: "admin", factory: factory("X") })).status, 400);
  assert.equal((await engineer("/profile", "POST", { role: "engineer", factory: factory("Check Works") })).status, 204);
  await rival("/profile", "POST", { role: "engineer", factory: factory("Rival Works") });
  await shopA("/profile", "POST", { role: "seller", seller: { ...place(19.11), name: "Check Shop A", type: "dealer", verified: true } });
  await shopB("/profile", "POST", { role: "seller", seller: { ...place(19.12), name: "Check Shop B", type: "dealer" } });
  const me = (await engineer("/me")).json<Session>();
  assert.equal(me.name, "Engineer");
  assert.ok(me.factoryId && !me.sellerId);
  assert.equal((await shopA("/seller")).json<{ verified: boolean }>().verified, false, "a shop verified itself");
});

step("stock added by a shop is found by the factory, with safe replacements apart", async () => {
  assert.equal((await shopA("/inventory", "POST", { scope: "seller", partId: PART, ...stock })).status, 204);
  await shopB("/inventory", "POST", { scope: "seller", partId: "p-6205-ntn", ...stock, qty: 3, minKeep: 1 });
  await rival("/inventory", "POST", { scope: "factory", partId: PART, ...stock, condition: "used" });
  await engineer("/inventory", "POST", { scope: "factory", partId: PART, ...stock });
  const r = (await engineer(`/search?partId=${PART}&radius=5000`)).json<SearchResult>();
  assert.deepEqual(r.exact.map((s) => s.name), ["Rival Works", "Check Shop A"], "own spares must not show");
  assert.deepEqual(r.substitutes.map((s) => [s.part.id, s.sellers[0].name, s.sellers[0].qty]), [["p-6205-ntn", "Check Shop B", 2]]);
});

step("nobody can change or delete another person's stock", async () => {
  const [item] = (await shopA("/inventory?scope=seller")).json<InventoryItem[]>();
  assert.equal((await shopB(`/inventory?id=${item.id}`, "PATCH", { ...stock, price: 1 })).status, 404);
  await shopB(`/inventory?id=${item.id}`, "DELETE");
  const [same] = (await shopA("/inventory?scope=seller")).json<InventoryItem[]>();
  assert.equal(same.price, 200);
});

step("only one shop wins, 8 times out of 8, when both accept at the same moment", async () => {
  for (let i = 0; i < 8; i++) {
    const { requestId, notifiedSellers } = (await send()).json<{ requestId: string; notifiedSellers: number }>();
    assert.equal(notifiedSellers, 2, "a factory's spares cannot be alerted");
    const before = (await shopA("/seller/requests")).json<IncomingRequest[]>().find((r) => r.id === requestId)!;
    assert.equal(before.delivery, null, "the address was shown before winning");

    const answers = await Promise.all([shopA, shopB].map((shop) => shop(`/request/${requestId}/accept`, "POST", offer)));
    const won = answers.map((a) => a.json<{ won: boolean }>().won);
    assert.equal(won.filter(Boolean).length, 1, `round ${i + 1}: ${won}`);

    const [winner, loser] = won[0] ? [shopA, shopB] : [shopB, shopA];
    const seen = async (shop: Person) => (await shop("/seller/requests")).json<IncomingRequest[]>().find((r) => r.id === requestId)!;
    assert.equal((await seen(winner)).delivery?.address, "Plot 5, Andheri");
    assert.deepEqual([(await seen(loser)).state, (await seen(loser)).delivery], ["taken", null]);

    const mine = (await engineer(`/request/${requestId}`)).json<PartRequest>();
    assert.equal(mine.status, "accepted");
    assert.equal((await rival(`/request/${requestId}`)).status, 404, "another factory could read the request");
    if (i === 0) assert.equal((await send()).json<{ existing?: boolean }>().existing, true);
    await engineer(`/request/${requestId}/received`, "POST");
    assert.equal((await engineer(`/request/${requestId}`)).json<PartRequest>().status, "delivered");
  }
});

step("decline and cancel", async () => {
  const { requestId } = (await send()).json<{ requestId: string }>();
  await shopA(`/request/${requestId}/decline`, "POST");
  assert.equal((await rival(`/request/${requestId}/cancel`, "POST")).status, 204);
  const r = (await engineer(`/request/${requestId}`)).json<PartRequest>();
  assert.deepEqual([r.status, r.responses.find((x) => x.name === "Check Shop A")?.status], ["open", "declined"], "another factory could cancel it");
  await engineer(`/request/${requestId}/cancel`, "POST");
  assert.equal((await shopB(`/request/${requestId}/accept`, "POST", offer)).json<{ won: boolean }>().won, false);
});

step("a stock sheet is previewed, then saved, and importing it again adds no doubles", async () => {
  const form = new FormData();
  form.set("file", new File(["Maal,Make,Sankhya,Rate\nBearing 6206-2RS,SKF,baara,290\nOil seal 35x52x7,NOK,4,95\nMotor coupling spider,,5,220\nBearing 6206-2RS,SKF,7,300\n"], "stock.csv"));
  form.set("scope", "seller");
  const { rows } = (await shopB("/inventory/import/preview", "POST", form)).json<{ rows: object[] }>();
  assert.equal(rows.length, 4);
  for (let i = 0; i < 2; i++) assert.equal((await shopB("/inventory/import/commit", "POST", { scope: "seller", rows })).status, 204);
  const items = (await shopB("/inventory?scope=seller")).json<InventoryItem[]>();
  assert.deepEqual(items.map((i) => [i.part?.id ?? i.freeText, i.qty]).sort(), [["Motor coupling spider", 5], ["p-6205-ntn", 3], ["p-6206-skf", 7], ["p-seal-35", 4]].sort());
});

step("a photo is read by the AI, kept private, and reaches the shops when the part is unknown", async () => {
  const photo = readFileSync(new URL("../../frontend/public/test-photos/1-bearing-skf-6205.jpg", import.meta.url));
  const scan = async () => {
    const form = new FormData();
    form.set("image", new File([new Uint8Array(photo)], "part.jpg"));
    return (await engineer("/identify", "POST", form)).json<IdentifyResult>();
  };
  const first = await scan();
  assert.equal(first.best.partId, PART);
  assert.equal((await scan()).source, "cache");
  assert.equal((await engineer(`/identify/${first.identifyId}`)).json<IdentifyResult>().best.partId, PART);
  const path = first.photoUrl!.replace("/api", "");
  assert.deepEqual([(await engineer(path)).status, (await rival(path)).status, (await shopA(path)).status], [200, 404, 404]);
  const { requestId } = (await send({ partId: null, description: "Round rubber part", photoUrl: first.photoUrl })).json<{ requestId: string }>();
  const asked = (await shopA("/seller/requests")).json<IncomingRequest[]>().find((r) => r.id === requestId)!;
  assert.equal(asked.photoUrl, first.photoUrl);
  assert.deepEqual([(await shopA(path)).status, (await rival(path)).status], [200, 404]);
});

step("machines are added, changed and deleted, only by their own factory, and requests remember them", async () => {
  const input = { name: "Check press", model: "Windsor 100T", location: "Bay 1", partIds: [PART, "p-seal-35"] };
  const { id } = (await engineer("/machines", "POST", input)).json<{ id: string }>();
  assert.deepEqual((await engineer(`/machines/${id}`)).json<Machine>().parts.map((p) => p.id), [PART, "p-seal-35"]);
  assert.equal((await rival(`/machines/${id}`)).status, 404);
  assert.equal((await rival(`/machines/${id}`, "PATCH", input)).status, 404);
  assert.equal((await rival(`/machines/${id}`, "DELETE")).status, 404);
  assert.equal((await shopA("/machines", "POST", input)).code, "WRONG_SIDE");
  assert.equal((await engineer("/machines", "POST", { ...input, partIds: ["no-such-part"] })).status, 400);
  assert.equal((await engineer(`/machines/${id}`, "PATCH", { ...input, name: "Check press 2", partIds: ["p-seal-35", PART, PART] })).status, 204);
  const changed = (await engineer(`/machines/${id}`)).json<Machine>();
  assert.deepEqual([changed.name, changed.parts.map((p) => p.id)], ["Check press 2", ["p-seal-35", PART]]);
  const requestId = await delivered(shopB, { machineId: id });
  assert.equal((await engineer(`/request/${requestId}`)).json<PartRequest>().machineName, "Check press 2");
  assert.equal((await engineer(`/machines/${id}`, "DELETE")).status, 204);
  assert.equal((await engineer(`/machines/${id}`)).status, 404);
  assert.equal((await engineer(`/request/${requestId}`)).json<PartRequest>().machineName, "Check press 2", "deleting a machine changed its old requests");
});

// ---------- Telegram, against the pretend Telegram in scripts/fake-telegram.mts ----------

const fake = startFakeTelegram();
const CHAT_A = 7_000_001, CHAT_B = 7_000_002, STRANGER = 7_000_099;
let updateId = Date.now();
const hook = (update: object, secret = FAKE_SECRET) =>
  fetch(`${API}/api/telegram`, { method: "POST", headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret }, body: JSON.stringify({ update_id: ++updateId, ...update }) });
const chat = (id: number) => ({ id, type: "private" });
const say = (from: number, extra: object) => hook({ message: { message_id: ++updateId % 100000, chat: chat(from), date: 0, ...extra } });
const tap = (from: number, messageId: number, data: string) => hook({ callback_query: { id: `tap-${++updateId}`, from: { id: from }, data, message: { message_id: messageId, chat: chat(from) } } });
const textOf = (c: { params: Record<string, unknown> }) => String(c.params.text ?? "");
/** Waits for a message to or change in a chat whose text matches, for work the backend does after answering. */
async function seen(chatId: number, text: RegExp, since = 0, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) {
    const hit = fake.textsIn(chatId).slice(since).find((c) => text.test(textOf(c)));
    if (hit) return hit;
  }
  throw new Error(`chat ${chatId} never showed ${text}. It showed:\n${fake.textsIn(chatId).slice(since).map(textOf).join("\n---\n") || "(nothing)"}`);
}
const count = (chatId: number) => fake.textsIn(chatId).length;
async function connect(shop: Person, chatId: number) {
  const { url } = (await shop("/seller/telegram", "POST")).json<{ url: string }>();
  assert.match(url, new RegExp(`^https://t\\.me/${FAKE_BOT}\\?start=[A-Za-z0-9_-]{24}$`));
  const code = new URL(url).searchParams.get("start")!;
  assert.equal((await say(chatId, { text: `/start ${code}` })).status, 200);
  return code;
}
const connected = async (shop: Person) => (await shop("/seller")).json<{ telegramConnected: boolean }>().telegramConnected;
async function telegramOn() {
  const mode = (await call("/health")).json<{ telegram?: string }>().telegram;
  if (mode !== "test") throw new Skip("start the backend with npm run dev:fake-telegram to check Telegram");
}

step("a shop connects Telegram with a one-time link that nobody else can use", async () => {
  await telegramOn();
  assert.equal((await engineer("/seller/telegram", "POST")).code, "WRONG_SIDE");
  assert.equal((await hook({ message: { message_id: 1, chat: chat(CHAT_A), text: "/start x" } }, "wrong-secret")).status, 401);

  const code = await connect(shopA, CHAT_A);
  await seen(CHAT_A, /^✅ Connected! Urgent part requests for Check Shop A/);
  assert.equal(await connected(shopA), true);
  await say(STRANGER, { text: `/start ${code}` });
  await seen(STRANGER, /expired or was already used/);
  assert.equal(await connected(shopA), true, "a used link moved the shop to another chat");
  await say(STRANGER, { text: "6205 x2 @100" });
  await seen(STRANGER, /open PartFinder → Shop → Connect Telegram/);

  // Telegram sends an update again when it thinks we were slow: it must be handled once.
  const before = count(CHAT_A);
  const again = { update_id: ++updateId, message: { message_id: 5, chat: chat(CHAT_A), text: "/help" } };
  for (let i = 0; i < 2; i++) await fetch(`${API}/api/telegram`, { method: "POST", headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": FAKE_SECRET }, body: JSON.stringify(again) });
  await seen(CHAT_A, /Send \/stop to turn alerts off/, before);
  assert.equal(count(CHAT_A) - before, 1, "the same update was answered twice");
  await connect(shopB, CHAT_B);
  assert.equal(await connected(shopB), true);
});

step("an urgent request reaches Telegram, and Accept there wins it and updates every message", async () => {
  await telegramOn();
  const [a0, b0] = [count(CHAT_A), count(CHAT_B)];
  const { requestId } = (await send()).json<{ requestId: string }>();
  const alertA = await seen(CHAT_A, /^🚨 URGENT PART REQUEST\nPart: SKF 6205-2RS/, a0);
  const alertB = await seen(CHAT_B, /You listed: NTN 6205LLU \(equivalent part\)/, b0);
  assert.match(textOf(alertA), /Factory area: Andheri · 1\.1 km from you\nMachine stopped 0 min ago/);
  const msgB = alertB.result!.message_id;

  await tap(CHAT_B, msgB, `a:${requestId}`);
  await seen(CHAT_B, /How soon can you deliver\?\nPrice: ₹200 incl\. GST/, b0);
  await tap(CHAT_B, msgB, `p:${requestId}`);
  await seen(CHAT_B, /Send your price in rupees/, b0);
  await say(CHAT_B, { text: "₹350" });
  await seen(CHAT_B, /Price: ₹350 incl\. GST/, b0);
  await tap(CHAT_B, msgB, `e:${requestId}:30:350`);
  await seen(CHAT_B, /₹350 · in 30 min\nHow will the part reach the factory\?/, b0);
  await tap(CHAT_B, msgB, `f:${requestId}:30:350:d`);

  const r = (await engineer(`/request/${requestId}`)).json<PartRequest>();
  const winner = r.responses.find((x) => x.status === "accepted");
  assert.deepEqual([r.status, winner?.name, winner?.price, winner?.etaMinutes, winner?.fulfilment], ["accepted", "Check Shop B", 350, 30, "deliver"]);
  await seen(CHAT_B, /^✅ Order confirmed!\nPart: NTN 6205LLU · ₹350 · in 30 min\nDeliver to: Check Works, Plot 5, Andheri\nContact: Asha/, b0);
  await seen(CHAT_A, /Already taken by another seller/, a0);
  await tap(CHAT_A, alertA.result!.message_id, `f:${requestId}:15:100:p`);
  assert.equal((await engineer(`/request/${requestId}`)).json<PartRequest>().responses.find((x) => x.status === "accepted")?.name, "Check Shop B", "a late tap changed the winner");
  assert.ok(fake.calls.some((c) => c.method === "answerCallbackQuery" && /Already taken/.test(String(c.params.text))));
  await engineer(`/request/${requestId}/received`, "POST");
});

step("decline and cancel reach Telegram, and a blocked chat gets no more alerts", async () => {
  await telegramOn();
  const [a0, b0] = [count(CHAT_A), count(CHAT_B)];
  const { requestId } = (await send()).json<{ requestId: string }>();
  const alertA = await seen(CHAT_A, /URGENT PART REQUEST/, a0);
  await seen(CHAT_B, /URGENT PART REQUEST/, b0);
  await tap(CHAT_A, alertA.result!.message_id, `d:${requestId}`);
  await seen(CHAT_A, /You declined this request/, a0);
  assert.equal((await engineer(`/request/${requestId}`)).json<PartRequest>().responses.find((x) => x.name === "Check Shop A")?.status, "declined");
  await engineer(`/request/${requestId}/cancel`, "POST");
  await seen(CHAT_B, /^❌ Request for 6205-2RS was cancelled by the factory\.$/, b0);

  // Blocking the bot in Telegram, or "Disconnect" in the app: no more alerts.
  await hook({ my_chat_member: { chat: chat(CHAT_B), from: { id: CHAT_B }, date: 0, old_chat_member: { status: "member" }, new_chat_member: { status: "kicked" } } });
  assert.equal(await connected(shopB), false);
  assert.equal((await shopA("/seller/telegram", "DELETE")).status, 204);
  assert.equal(await connected(shopA), false);
  await seen(CHAT_A, /Alerts are off for Check Shop A/, a0);
  // A chat that fails when we send (the person blocked the bot long ago) disconnects the shop too.
  await connect(shopA, BLOCKED_CHAT);
  assert.equal(await connected(shopA), true);
  const next = (await send()).json<{ requestId: string }>().requestId;
  for (const end = Date.now() + 8000; (await connected(shopA)) && Date.now() < end;) await new Promise((r) => setTimeout(r, 200));
  assert.equal(await connected(shopA), false, "a blocked chat stayed connected");
  await engineer(`/request/${next}/cancel`, "POST");
});

step("stock is added through the bot, by text and by photo, only after Save all", async () => {
  await telegramOn();
  await connect(shopB, CHAT_B);
  const qtyOf = async (part: string) => (await shopB("/inventory?scope=seller")).json<InventoryItem[]>().find((i) => i.part?.id === part)?.qty;
  const b0 = count(CHAT_B);
  await say(CHAT_B, { text: "SKF 6205-2RS x12 @180\nFenner B-52 x6 @345\nBlue gear oil 2 pcs" });
  const preview = await seen(CHAT_B, /^I read 3 lines from your text:/, b0);
  assert.match(textOf(preview), /✅ SKF 6205-2RS — 12 pcs · ₹180/);
  assert.match(textOf(preview), /❓ Blue gear oil — 2 pcs/);
  assert.equal(await qtyOf(PART), undefined, "saved before Save all");
  await tap(CHAT_B, preview.result!.message_id, "s:save");
  await seen(CHAT_B, /Saved 3 rows to your stock/, b0);
  assert.equal(await qtyOf(PART), 12);
  assert.ok((await shopB("/inventory?scope=seller")).json<InventoryItem[]>().some((i) => i.freeText === "Blue gear oil"));

  await say(CHAT_B, { text: "is anyone there?" });
  await seen(CHAT_B, /I did not understand that/, b0);
  const p0 = count(CHAT_B);
  await say(CHAT_B, { photo: [{ file_id: "small", file_size: 1000 }, { file_id: "stock-book", file_size: 100000 }] });
  const read = await seen(CHAT_B, /^I read \d+ lines from your photo:/, p0, 60_000);
  assert.match(textOf(read), /SKF 6205-2RS — 12 pcs · ₹180/);
  await tap(CHAT_B, read.result!.message_id, "s:cancel");
  await seen(CHAT_B, /nothing was saved/, p0);
  await tap(CHAT_B, read.result!.message_id, "s:save");
  await seen(CHAT_B, /too old\. Send it again/, p0);
});

step("the second wave reaches a new shop after 10 minutes, once", async () => {
  const { requestId } = (await send()).json<{ requestId: string }>();
  const late = await person("Shop C");
  await late("/profile", "POST", { role: "seller", seller: { ...place(19.105), name: "Check Shop C", type: "dealer" } });
  assert.equal((await engineer(`/request/${requestId}`)).json<PartRequest>().responses.length, 2, "sent before 10 minutes");
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  ok(await db().from("requests").update({ created_at: ago(11), breakdown_started_at: ago(12) }).eq("id", requestId));
  const after = (await engineer(`/request/${requestId}`)).json<PartRequest>();
  assert.deepEqual(after.responses.filter((x) => x.wave === 2).map((x) => x.name), ["Check Shop C"]);
  assert.equal((await engineer("/request")).json<PartRequest[]>().find((r) => r.id === requestId)!.responses.length, 3, "the second wave went out twice");
  assert.ok((await late("/seller/requests")).json<IncomingRequest[]>().some((r) => r.id === requestId));
  assert.equal((await late(`/request/${requestId}/accept`, "POST", offer)).json<{ won: boolean }>().won, true);
});

step("an Excel sheet is read, with the AI naming unclear columns, and a stock book photo is read too", async () => {
  const sheet = (mapping?: string[]) => {
    const form = new FormData();
    form.set("file", new File([fixture("messy-stock.xlsx")], "stock.xlsx"));
    form.set("scope", "seller");
    if (mapping) form.set("mapping", JSON.stringify(mapping));
    return shopB("/inventory/import/preview", "POST", form);
  };
  const mapped = (await sheet(["name", "brand", "qty", "price", "condition", "ignore"])).json<ImportPreview>();
  assert.deepEqual([mapped.rows[0].part?.id, mapped.rows[0].qty, mapped.rows[0].price], [PART, 12, 180]);
  const guessed = (await sheet()).json<ImportPreview>();
  assert.equal(guessed.aiColumns, true, "the AI was not asked about the unclear headings");
  assert.equal(guessed.mapping[2], "qty");

  const form = new FormData();
  form.set("image", new File([fixture("stock-book.jpg")], "page.jpg"));
  form.set("scope", "seller");
  const page = await shopB("/inventory/import/photo", "POST", form);
  assert.equal(page.status, 200, page.text);
  const read = page.json<ImportPreview>();
  assert.equal(read.source, "photo");
  const found = read.rows.find((r) => r.part?.id === PART);
  assert.deepEqual([found?.qty, found?.price], [12, 180], JSON.stringify(read.rows.map((r) => [r.raw, r.qty, r.price])));
  assert.ok(read.rows.some((r) => !r.part && /coupling/i.test(r.raw)), "the unknown line was dropped");
});

step("photo scans are limited to 10 a minute for each person", async () => {
  const photo = readFileSync(new URL("../../frontend/public/test-photos/1-bearing-skf-6205.jpg", import.meta.url));
  let refused = 0, tries = 0;
  // 21 quick tries always put 11 in the same minute, even when the clock turns over halfway.
  while (!refused && tries < 21) {
    tries++;
    const form = new FormData();
    form.set("image", new File([new Uint8Array(photo)], "part.jpg"));
    const r = await rival("/identify", "POST", form);
    if (r.status === 429) refused = tries;
    else assert.equal(r.status, 200, r.text);
  }
  assert.ok(refused >= 11, `refused at try ${refused}`);
});

step("a delivered request is rated once, and two wrong-part reports hide the shop", async () => {
  const open = (await send()).json<{ requestId: string }>().requestId;
  assert.equal((await engineer(`/request/${open}/rate`, "POST", { stars: 5, wrongPart: false })).code, "NOT_DELIVERED");
  await engineer(`/request/${open}/cancel`, "POST");
  const first = await delivered(shopA);
  assert.equal((await rival(`/request/${first}/rate`, "POST", { stars: 1, wrongPart: true })).status, 404);
  assert.equal((await engineer(`/request/${first}/rate`, "POST", { stars: 0, wrongPart: false })).status, 400);
  assert.equal((await engineer(`/request/${first}/rate`, "POST", { stars: 2, wrongPart: true })).status, 204);
  assert.equal((await engineer(`/request/${first}/rate`, "POST", { stars: 5, wrongPart: false })).code, "ALREADY_RATED");
  assert.deepEqual((await engineer(`/request/${first}`)).json<PartRequest>().rating, { stars: 2, wrongPart: true });
  const listed = (await engineer(`/search?partId=${PART}&radius=5000`)).json<SearchResult>().exact.find((s) => s.name === "Check Shop A");
  assert.equal(listed?.rating, 2);
  await engineer(`/request/${await delivered(shopA)}/rate`, "POST", { stars: 1, wrongPart: true });
  const names = (await engineer(`/search?partId=${PART}&radius=5000`)).json<SearchResult>().exact.map((s) => s.name);
  assert.ok(!names.includes("Check Shop A"), "a shop with two wrong-part reports is still listed");
});

step("stats, the shortage map and the CSV export show only what each person may see", async () => {
  const stats = (await engineer("/stats")).json<FactoryStats>();
  assert.ok(stats.requests >= 12 && stats.delivered >= 11, JSON.stringify(stats));
  assert.equal((await shopA("/stats")).code, "WRONG_SIDE");
  assert.equal((await call("/stats/shortage")).status, 401);
  const map = (await shopB("/stats/shortage?days=1")).json<ShortageArea[]>();
  const andheri = map.find((a) => a.area === "Andheri");
  assert.ok(andheri && andheri.requests >= 12, JSON.stringify(andheri));
  assert.ok(!JSON.stringify(map).includes("Check Works"), "the map named a factory");
  assert.equal((await shopB("/stats/shortage?category=nonsense")).status, 400);
  const csv = await engineer("/request/export");
  assert.match(csv.type, /text\/csv/);
  assert.ok(csv.text.includes("Check press 2") && csv.text.split("\r\n").length >= 13);
  assert.equal((await rival("/request/export")).text.trim().split("\r\n").length, 1, "another factory's requests were exported");
});

step("only ADMIN_EMAILS reach the admin pages", async () => {
  assert.equal((await engineer("/me")).json<Session>().admin, false);
  for (const [path, method] of [["/admin/shops", "GET"], ["/admin/stats", "GET"], [`/admin/shops?id=${randomUUID()}`, "PATCH"]]) {
    assert.equal((await shopA(path, method, method === "PATCH" ? { verified: true } : undefined)).code, "NOT_ADMIN", path);
  }
  assert.equal((await call("/admin/stats")).status, 401);
});

step("nonsense input is refused politely", async () => {
  assert.equal((await engineer("/request/not-an-id")).status, 404);
  assert.equal((await send({ partId: "no-such-part" })).status, 404);
  assert.equal((await send({ radiusM: 9_999_999 })).status, 400);
  assert.equal((await shopA("/inventory", "POST", { scope: "seller", partId: PART, ...stock, qty: -1 })).status, 400);
  assert.equal((await shopA("/inventory", "POST", { scope: "seller", partId: "no-such-part", ...stock })).status, 400);
});

/** Removes every check account, also those of a run that was stopped halfway. */
async function cleanUp() {
  const all = ok(await db().auth.admin.listUsers({ perPage: 1000 })).users;
  const users = all.filter((u) => /^check-.+@partfinder\.example$/.test(u.email ?? "")).map((u) => u.id);
  const profiles = ok(await db().from("profiles").select("factory_id, seller_id").in("id", users)) ?? [];
  const photos = ok(await db().from("scans").select("photo_path").in("user_id", users)) ?? [];
  if (photos.length) ok(await db().storage.from("part-photos").remove(photos.map((p) => p.photo_path)));
  ok(await db().from("factories").delete().in("id", profiles.flatMap((p) => p.factory_id ?? [])));
  ok(await db().from("sellers").delete().in("id", profiles.flatMap((p) => p.seller_id ?? [])));
  for (const id of users) ok(await db().auth.admin.deleteUser(id));
}

ok(await db().from("profiles").select("id").limit(1)); // stops here if the tables are missing, before making any account
await cleanUp(); // a run that was stopped halfway left accounts that would confuse this one
let failed = 0, skipped = 0;
try {
  for (const [name, run] of steps) {
    const start = Date.now();
    try {
      await run();
      console.log(`ok    ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
    } catch (e) {
      if (e instanceof Skip) {
        skipped++;
        console.log(`skip  ${name}: ${e.message}`);
        continue;
      }
      failed++;
      console.log(`FAIL  ${name}\n      ${e instanceof Error ? e.message.split("\n").slice(0, 8).join("\n      ") : e}`);
    }
  }
} finally {
  await Promise.all([cleanUp(), fake.close()]);
}
const ran = steps.length - skipped;
console.log(failed ? `${failed} of ${ran} failed` : `All ${ran} passed${skipped ? `, ${skipped} skipped` : ""}. The check accounts are deleted.`);
process.exitCode = failed ? 1 : 0;
