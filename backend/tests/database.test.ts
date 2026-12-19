import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { before, test } from "node:test";

// Runs the real migration in a small Postgres inside Node. No Supabase or internet needed.
const db = new PGlite();
const USER = "00000000-0000-4000-8000-0000000000aa";
const one = async <T>(sql: string, args: unknown[] = []) => Object.values((await db.query<Record<string, T>>(sql, args)).rows[0] ?? {})[0] as T;

const place = { name: "Test Works", area: "Hingna", address: "Plot 1", phone: "+91 00000 00000", lat: 21.1075, lng: 78.992 };
let factory = "", near = "", far = "";

const request = (part: string | null, targets: object[] = [], extra: object = {}) =>
  one<{ requestId: string; notifiedSellers: number; existing?: boolean }>("select public.create_request($1, $2, $3, $4)", [
    factory, USER, { part_id: part, allow_substitutes: true, radius_m: 5000, breakdown_started_at: new Date().toISOString(), ...extra }, targets,
  ]);
const target = (seller: string, part: string | null = null) => ({ seller_id: seller, kind: part ? "listed" : "ask", offered_part_id: part, price: part ? 180 : null, distance_m: 900 });
const accept = (id: string, seller: string) => one<boolean>("select public.accept_request($1, $2, 200, 30, 'deliver')", [id, seller]);
const shop = (name: string, lat: number, categories: string[] = []) =>
  one<string>("insert into public.sellers (name, type, area, address, phone, lat, lng, categories) values ($1, 'dealer', 'A', 'B', 'C', $2, 78.992, $3) returning id", [name, lat, categories]);

before(async () => {
  // The parts of Supabase that the migration expects to find.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users (id uuid primary key);
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    alter default privileges in schema public grant all on tables to anon, authenticated;
    insert into auth.users values ('${USER}');
  `);
  const folder = new URL("../../supabase/migrations/", import.meta.url);
  for (const file of readdirSync(folder).filter((f) => f.endsWith(".sql")).sort()) await db.exec(readFileSync(new URL(file, folder), "utf8"));
  await db.exec("set role service_role"); // what the backend's secret key uses, so a missing permission fails here
  await db.exec(`insert into public.parts (id, name, category, brand, part_number) values
    ('b1', 'Bearing', 'ball_bearing', 'SKF', '6205'), ('b2', 'Bearing', 'ball_bearing', 'FAG', '6205'), ('v1', 'Belt', 'v_belt', 'Fenner', 'B-52')`);
  factory = await one("select public.create_factory($1, $2)", [USER, { ...place, contact_name: "Desk", downtime_cost_per_hour: 5000, typical_wait_hours: 24 }]);
  near = await shop("Near", 21.115, ["ball_bearing"]);
  far = await shop("Far", 21.3, ["ball_bearing"]);
});

test("the public key can reach no table and no function", async () => {
  const open = await db.query(`
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace, (values ('anon'), ('authenticated')) r(name)
    where n.nspname = 'public' and c.relkind = 'r' and (not c.relrowsecurity or has_table_privilege(r.name, c.oid, 'select, insert, update, delete'))
    union all
    select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace, (values ('anon'), ('authenticated')) r(name)
    where n.nspname = 'public' and has_function_privilege(r.name, p.oid, 'execute')`);
  assert.deepEqual(open.rows, []);
  assert.equal(await one("select has_function_privilege('service_role', 'public.accept_request(uuid, uuid, int, int, text)', 'execute')"), true);
});

test("setting up twice keeps the first factory, and its spares shop follows the factory's details", async () => {
  assert.equal(await one("select public.create_factory($1, $2)", [USER, { ...place, name: "Second" }]), factory);
  await db.query("update public.factories set name = 'Renamed' where id = $1", [factory]);
  assert.equal(await one("select name from public.sellers where factory_id = $1", [factory]), "Renamed");
});

test("search offers only fresh, spare, nearby stock from someone else", async () => {
  const own = await one<string>("select id from public.sellers where factory_id = $1", [factory]);
  const stock = (seller: string, part: string, qty: number, keep = 0, shared = true, days = 0) =>
    db.query("insert into public.inventory (seller_id, part_id, qty, price, min_keep, available_to_others, updated_at) values ($1, $2, $3, 100, $4, $5, now() - make_interval(days => $6))", [seller, part, qty, keep, shared, days]);
  const [kept, hidden, old] = [await shop("Kept", 21.11), await shop("Hidden", 21.11), await shop("Old", 21.11)];
  await stock(near, "b1", 5, 2);
  await stock(far, "b1", 5);
  await stock(own, "b1", 5);
  await stock(kept, "b1", 2, 2);
  await stock(hidden, "b1", 5, 0, false);
  await stock(old, "b1", 5, 0, true, 31);
  const { rows } = await db.query<{ name: string; qty: number; distance_m: number }>("select * from public.nearby_stock(array['b1', 'b2'], 21.1075, 78.992, 5000, $1)", [factory]);
  assert.deepEqual(rows.map((r) => [r.name, r.qty, r.distance_m]), [["Near", 3, 834]]);
  await db.query("delete from public.sellers where id = any ($1)", [[kept, hidden, old]]);
});

test("ask nearby: shops in the same category, and new shops that have not said what they sell", async () => {
  const fresh = await shop("New shop", 21.108);
  const ask = async (category: string | null) => (await db.query<{ id: string }>("select id from public.nearby_shops($1, 21.1075, 78.992, 5000)", [category])).rows.map((r) => r.id);
  assert.deepEqual(await ask("ball_bearing"), [fresh, near]);
  assert.deepEqual(await ask("v_belt"), [fresh]);
  assert.deepEqual(await ask(null), [fresh, near]);
  await db.query("delete from public.sellers where id = $1", [fresh]);
});

test("the first seller wins, the second is too late, and a repeat tap by the winner is still a win", async () => {
  const { requestId, notifiedSellers } = await request("b1", [target(near, "b1"), target(far)]);
  assert.equal(notifiedSellers, 2);
  assert.deepEqual([await accept(requestId, near), await accept(requestId, far), await accept(requestId, near)], [true, false, true]);
  const { rows } = await db.query("select seller_id, status, price, offered_part_id from public.responses where request_id = $1 order by status", [requestId]);
  assert.deepEqual(rows, [{ seller_id: near, status: "accepted", price: 200, offered_part_id: "b1" }, { seller_id: far, status: "too_late", price: null, offered_part_id: null }]);
  assert.equal(await one("select avg_response_minutes from public.sellers where id = $1", [near]), 1);

  await db.query("update public.requests set status = 'delivered' where id = $1", [requestId]);
  assert.equal(await one("select completed_orders from public.sellers where id = $1", [near]), 1);
});

test("a seller who was not alerted cannot accept", async () => {
  const { requestId } = await request("b1", [target(near, "b1")]);
  assert.equal(await accept(requestId, far), false);
  assert.equal(await one("select status from public.requests where id = $1", [requestId]), "open");
  await db.query("update public.requests set status = 'cancelled' where id = $1", [requestId]);
  assert.equal(await accept(requestId, near), false);
});

test("the same part is asked for once, until the old request has expired", async () => {
  const first = await request("b2", [target(near)]);
  assert.deepEqual(await request("b2", [target(near), target(far)]), { requestId: first.requestId, existing: true, notifiedSellers: 1 });
  await db.query("update public.requests set created_at = now() - interval '31 minutes' where id = $1", [first.requestId]);
  assert.equal(await accept(first.requestId, near), false);
  assert.notEqual((await request("b2", [target(near)])).requestId, first.requestId);
  // Parts that are not in the catalogue have no number to compare, so each description is its own request.
  const unknown = [await request(null, [], { description: "Round rubber part" }), await request(null, [], { description: "Round rubber part" })];
  assert.notEqual(unknown[0].requestId, unknown[1].requestId);
});

test("the daily photo limit stops at the limit", async () => {
  const calls = [];
  for (let i = 0; i < 3; i++) calls.push(await one("select public.count_ai_call(2)"));
  assert.deepEqual(calls, [true, true, false]);
  assert.equal(await one("select public.count_ai_call(0)"), false);
});

test("the second wave goes out once, after 10 minutes, to shops not yet alerted", async () => {
  const { requestId } = await request("v1", [target(near)]);
  const wave = (targets: object[]) => one<number>("select public.send_next_wave($1, $2)", [requestId, targets]);
  assert.equal(await wave([target(far)]), 0, "too early");
  await db.query("update public.requests set created_at = now() - interval '11 minutes' where id = $1", [requestId]);
  assert.equal(await wave([target(near), target(far)]), 1, "the shop from wave 1 is not alerted twice");
  assert.equal(await wave([target(far)]), 0, "only one second wave");
  const { rows } = await db.query("select seller_id, wave from public.responses where request_id = $1 order by wave", [requestId]);
  assert.deepEqual(rows, [{ seller_id: near, wave: 1 }, { seller_id: far, wave: 2 }]);
  await db.query("update public.requests set status = 'cancelled' where id = $1", [requestId]);
});

test("ratings make an average, and two wrong-part flags hide the shop from search and alerts", async () => {
  const bad = await shop("Bad parts", 21.109, ["ball_bearing"]);
  await db.query("insert into public.inventory (seller_id, part_id, qty, price) values ($1, 'b2', 5, 100)", [bad]);
  const delivered = async () => {
    const id = await one<string>("insert into public.requests (factory_id, part_id, radius_m, status, accepted_seller_id, breakdown_started_at) values ($1, 'b2', 5000, 'delivered', $2, now()) returning id", [factory, bad]);
    return id;
  };
  const rate = async (stars: number, wrong: boolean) => db.query("insert into public.ratings (request_id, seller_id, stars, wrong_part) values ($1, $2, $3, $4)", [await delivered(), bad, stars, wrong]);
  const listed = async () => (await db.query<{ seller_id: string }>("select seller_id from public.nearby_stock(array['b2'], 21.1075, 78.992, 5000, $1)", [factory])).rows.some((r) => r.seller_id === bad);
  const asked = async () => (await db.query<{ id: string }>("select id from public.nearby_shops('ball_bearing', 21.1075, 78.992, 5000)")).rows.some((r) => r.id === bad);

  await rate(5, false);
  await rate(2, true);
  assert.deepEqual((await db.query("select rating::float as rating, rating_count, wrong_part_flags, hidden from public.sellers where id = $1", [bad])).rows, [{ rating: 3.5, rating_count: 2, wrong_part_flags: 1, hidden: false }]);
  assert.equal(await listed(), true);
  await rate(1, true);
  assert.equal(await one("select hidden from public.sellers where id = $1", [bad]), true);
  assert.deepEqual([await listed(), await asked()], [false, false]);
  await db.query("delete from public.sellers where id = $1", [bad]);
});

test("the per-minute photo limit is counted for each person", async () => {
  const calls = [];
  for (let i = 0; i < 3; i++) calls.push(await one("select public.count_scan($1, 2)", [USER]));
  assert.deepEqual(calls, [true, true, false]);
});

test("a machine is saved with its parts in order, and only by its own factory", async () => {
  const save = (id: string | null, parts: string[], owner = factory) =>
    one<string | null>("select public.save_machine($1, $2, $3, $4)", [owner, id, { name: "Press", model: "P-1", location: "Bay A" }, parts]);
  const id = (await save(null, ["v1", "b1"]))!;
  const parts = async () => (await db.query<{ part_id: string }>("select part_id from public.machine_parts where machine_id = $1 order by position", [id])).rows.map((r) => r.part_id);
  assert.deepEqual(await parts(), ["v1", "b1"]);
  assert.equal(await save(id, ["b2"]), id);
  assert.deepEqual(await parts(), ["b2"]);
  const other = await one<string>("insert into public.factories (name, area, address, contact_name, phone, lat, lng) values ('Other', 'X', 'Y', 'Z', 'P', 21, 79) returning id");
  assert.equal(await save(id, [], other), null);
  assert.deepEqual(await parts(), ["b2"], "another factory changed nothing");
  await db.query("update public.machines set archived = true where id = $1", [id]);
  assert.equal(await save(id, ["v1"]), null, "a deleted machine was changed");
});

test("the shortage map counts requests by area and part type", async () => {
  const { rows } = await db.query<{ area: string; category: string; requests: number }>("select area, category, requests from public.shortage_map(now() - interval '1 day', null)");
  const bearings = rows.find((r) => r.area === "Hingna" && r.category === "ball_bearing");
  assert.ok(bearings && bearings.requests > 0);
  assert.ok(rows.some((r) => r.category === "other"), "requests for unknown parts are counted too");
  const belts = await db.query<{ category: string }>("select category from public.shortage_map(now() - interval '1 day', 'v_belt')");
  assert.deepEqual([...new Set(belts.rows.map((r) => r.category))], ["v_belt"]);
});

test("a Telegram link works once, only within 15 minutes, and a chat belongs to one shop", async () => {
  const link = (code: string, seller: string, minutes = 15) =>
    db.query("insert into public.telegram_links (code_hash, seller_id, expires_at) values ($1, $2, now() + make_interval(mins => $3))", [code, seller, minutes]);
  const use = (code: string, chat: number) => one<string | null>("select public.use_telegram_link($1, $2)", [code, chat]);
  const chatOf = (seller: string) => one<string | null>("select telegram_chat_id::text from public.sellers where id = $1", [seller]);

  await link("h-near", near);
  assert.equal(await use("h-near", 5001), near);
  assert.equal(await chatOf(near), "5001");
  assert.equal(await use("h-near", 5002), null, "a used code does not work again");
  assert.equal(await chatOf(near), "5001");

  await link("h-old", far, -1);
  assert.equal(await use("h-old", 5003), null, "an expired code does not work");
  assert.equal(await chatOf(far), null);

  // The same phone links another shop: it leaves the first one, since a chat belongs to one shop.
  await link("h-far", far);
  assert.equal(await use("h-far", 5001), far);
  assert.equal(await chatOf(far), "5001");
  assert.equal(await chatOf(near), null);
  assert.equal(await one("select count(*)::int from public.telegram_links where seller_id = $1", [far]), 0, "unused links of the shop are gone");
  await db.query("update public.sellers set telegram_chat_id = null, telegram_since = null");
});

test("a Telegram update is handled once, even when Telegram sends it again", async () => {
  assert.equal(await one("select public.first_telegram_update(77)"), true);
  assert.equal(await one("select public.first_telegram_update(77)"), false);
  assert.equal(await one("select public.first_telegram_update(78)"), true);
});
