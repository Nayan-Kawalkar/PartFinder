import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261217000000_init.sql", import.meta.url), "utf8"));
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
