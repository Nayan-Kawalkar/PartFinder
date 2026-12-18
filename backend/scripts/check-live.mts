import { createServerClient } from "@supabase/ssr";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IdentifyResult, IncomingRequest, InventoryItem, PartRequest, SearchResult, Session } from "@/lib/types";
import { db, ok } from "../lib/supabase";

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
  return { status: res.status, code: res.ok ? null : JSON.parse(text).error.code, json: <T,>() => JSON.parse(text) as T };
}

const steps: [string, () => Promise<void>][] = [];
const step = (name: string, run: () => Promise<void>) => steps.push([name, run]);

type Person = Awaited<ReturnType<typeof person>>;
let engineer: Person, rival: Person, shopA: Person, shopB: Person;
const place = (lat: number) => ({ area: "Andheri", address: "Plot 5, Andheri", phone: "+91 98765 43210", lat, lng: 72.87 });
const factory = (name: string) => ({ ...place(19.1), name, contactName: "Asha", downtimeCostPerHour: 6000, typicalWaitHours: 24 });
const stock = { qty: 5, price: 200, condition: "new", minKeep: 0, availableToOthers: true };
const send = (extra: object = {}) => engineer("/request", "POST", { partId: PART, allowSubstitutes: true, radiusM: 5000, breakdownStartedAt: new Date().toISOString(), ...extra });
const offer = { price: 190, etaMinutes: 30, fulfilment: "deliver", addToStock: false };

step("nobody gets in without signing in", async () => {
  for (const path of ["/me", "/factory", "/seller", "/machines", "/request", "/seller/requests", "/inventory?scope=seller", `/search?partId=${PART}`, "/search?q=6205", `/photo/${randomUUID()}`]) {
    assert.equal((await call(path)).status, 401, path);
  }
  assert.equal((await call("/request", "POST", {})).status, 401);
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

step("nonsense input is refused politely", async () => {
  assert.equal((await engineer("/request/not-an-id")).status, 404);
  assert.equal((await send({ partId: "no-such-part" })).status, 404);
  assert.equal((await send({ radiusM: 9_999_999 })).status, 400);
  assert.equal((await shopA("/inventory", "POST", { scope: "seller", partId: PART, ...stock, qty: -1 })).status, 400);
  assert.equal((await shopA("/inventory", "POST", { scope: "seller", partId: "no-such-part", ...stock })).status, 400);
});

/** Also removes accounts left behind by a run that was stopped halfway. */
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
let failed = 0;
try {
  for (const [name, run] of steps) {
    const start = Date.now();
    try {
      await run();
      console.log(`ok    ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
    } catch (e) {
      failed++;
      console.log(`FAIL  ${name}\n      ${e instanceof Error ? e.message.split("\n").slice(0, 8).join("\n      ") : e}`);
    }
  }
} finally {
  await cleanUp();
}
console.log(failed ? `${failed} of ${steps.length} failed` : `All ${steps.length} passed. The check accounts are deleted.`);
process.exitCode = failed ? 1 : 0;
