import { DEMO_FACTORY_ID, DEMO_SELLER_ID, FACTORY, INVENTORY, MACHINES, PARTS, REGION_FACTORIES, REGION_HISTORY, SELLER_PROFILE, SELLERS } from "../../frontend/mocks/data";
import { DEMO_EMAIL } from "../lib/demo";
import { fromFactory } from "../lib/rows";
import { db, ok } from "../lib/supabase";

// Puts the demo parts, shops, stock and demo account in the database: npm run seed
// Safe to run again: it resets the demo to the start and leaves real factories, shops and requests alone.
// Run it shortly before a demo, because stock older than 30 days is hidden from search.

const id = (kind: number, n: number) => `00000000-0000-4000-8${kind}00-${String(n).padStart(12, "0")}`;
const shopId = (s: string) => id(1, Number(s.slice(1)));
const [FACTORY_ID, NEIGHBOUR_ID] = [id(2, 1), id(2, 2)];
const machineId = (m: string) => id(3, Number(m.slice(1)));
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const HOUR = 60, DAY = 24 * HOUR;

const REGION = REGION_FACTORIES.map((f) => ({ ...f, id: id(2, f.n) }));
const HISTORY = REGION_HISTORY;

const neighbour = {
  ...FACTORY, name: "Hingna Packaging (demo)", address: "Plot 00 (demo), Hingna MIDC", contactName: "Stores desk", phone: "+91 00000 00099", lat: 21.1105, lng: 78.9801,
};

ok(await db().from("parts").upsert(PARTS.map((p) => ({ id: p.id, name: p.name, category: p.category, brand: p.brand, part_number: p.partNumber, specs: p.specs, image_url: p.imageUrl }))));
ok(await db().from("sellers").upsert(SELLERS.map((s) => ({
  id: shopId(s.id), name: s.name, type: s.type, area: s.area, address: s.id === DEMO_SELLER_ID ? SELLER_PROFILE.address : `${s.area} (demo), Nagpur`, phone: s.phone,
  lat: s.lat, lng: s.lng, verified: s.verified, completed_orders: s.completedOrders, avg_response_minutes: s.avgResponseMinutes, categories: s.categories,
  rating: null, rating_count: 0, wrong_part_flags: 0, hidden: false, // the ratings below count them again
}))));
// The database adds a hidden shop for each factory's own spares.
ok(await db().from("factories").upsert([
  { id: FACTORY_ID, ...fromFactory(FACTORY) }, { id: NEIGHBOUR_ID, ...fromFactory(neighbour) },
  ...REGION.map(({ id, ...f }) => ({ id, ...fromFactory({ ...neighbour, ...f, address: `Plot 00 (demo), ${f.area}` }) })),
]));
const spares = ok(await db().from("sellers").select("id").eq("factory_id", FACTORY_ID).single())!.id;

const shelves = [...SELLERS.map((s) => shopId(s.id)), spares];
ok(await db().from("inventory").delete().in("seller_id", shelves));
ok(await db().from("inventory").insert(INVENTORY.map(([owner, part_id, qty, price, condition, hours, min_keep = 0]) => ({
  seller_id: owner === DEMO_FACTORY_ID ? spares : shopId(owner), part_id, qty, price, condition, min_keep,
  available_to_others: !(owner === DEMO_FACTORY_ID && part_id === "p-lc1d25"), updated_at: ago(hours * HOUR),
}))));

// The demo machines as they were. Machines added during a demo are removed.
const demoMachines = MACHINES.map((m) => machineId(m.id));
ok(await db().from("machines").delete().eq("factory_id", FACTORY_ID).not("id", "in", `(${demoMachines.join(",")})`));
ok(await db().from("machines").upsert(MACHINES.map((m) => ({ id: machineId(m.id), factory_id: FACTORY_ID, name: m.name, model: m.model, location: m.location, archived: false }))));
ok(await db().from("machine_parts").delete().in("machine_id", demoMachines));
ok(await db().from("machine_parts").insert(MACHINES.flatMap((m) => m.partIds.map((part_id, position) => ({ machine_id: machineId(m.id), part_id, position })))));

// Requests: three old ones for the history page, two waiting for the demo shop, and the region's month. Their ratings go with them.
ok(await db().from("requests").delete().in("factory_id", [FACTORY_ID, NEIGHBOUR_ID, ...REGION.map((f) => f.id)]));
const past = async (part_id: string, seller: string, days: number, downMinutes: number, price: number, machine: string, stars: number) => {
  const start = days * DAY;
  const request = ok(await db().from("requests").insert({
    factory_id: FACTORY_ID, part_id, machine_id: machineId(machine), radius_m: 5000, status: "delivered", accepted_seller_id: shopId(seller),
    breakdown_started_at: ago(start), created_at: ago(start - 3), accepted_at: ago(start - 8), resolved_at: ago(start - downMinutes),
  }).select("id").single())!;
  ok(await db().from("responses").insert({ request_id: request.id, seller_id: shopId(seller), kind: "listed", status: "accepted", offered_part_id: part_id, condition: "new", price, eta_minutes: 30, fulfilment: "deliver", distance_m: 1100, created_at: ago(start - 3), updated_at: ago(start - 8) }));
  ok(await db().from("ratings").insert({ request_id: request.id, seller_id: shopId(seller), stars }));
};
const waiting = async (part_id: string, minutes: number, price: number | null) => {
  const request = ok(await db().from("requests").insert({ factory_id: NEIGHBOUR_ID, part_id, radius_m: 5000, breakdown_started_at: ago(minutes + 6), created_at: ago(minutes) }).select("id").single())!;
  ok(await db().from("responses").insert({ request_id: request.id, seller_id: shopId(DEMO_SELLER_ID), kind: price ? "listed" : "ask", offered_part_id: price ? part_id : null, price, condition: price ? "new" : null, distance_m: 728, created_at: ago(minutes) }));
};
await past("p-6206-skf", "s1", 3, 52, 290, "m2", 5);
await past("p-mcb-c16", "s6", 11, 74, 1420, "m2", 4);
await past("p-seal-35", "s1", 19, 41, 95, "m3", 5);
await waiting("p-6206-skf", 4, 290);
await waiting("p-6203-skf", 9, null);
ok(await db().from("requests").insert(HISTORY.map(([f, part_id, days], i) => {
  const start = days * DAY, delivered = i % 4 !== 3; // one in four found nobody in time
  return {
    factory_id: REGION[f].id, part_id, description: part_id ? null : "Gear coupling spider, about 28 mm", radius_m: 5000, status: delivered ? "delivered" : "expired",
    accepted_seller_id: delivered ? shopId(`s${1 + (i % SELLERS.length)}`) : null, breakdown_started_at: ago(start + 5), created_at: ago(start),
    accepted_at: delivered ? ago(start - 4 - (i % 9)) : null, resolved_at: delivered ? ago(start - 45 - i * 3) : null,
  };
})));

const password = process.env.DEMO_PASSWORD;
if (password) {
  const { users } = ok(await db().auth.admin.listUsers({ perPage: 1000 }));
  const old = users.find((u) => u.email === DEMO_EMAIL);
  const details = { password, email_confirm: true, user_metadata: { full_name: "Demo account" } };
  const { user } = ok(old ? await db().auth.admin.updateUserById(old.id, details) : await db().auth.admin.createUser({ email: DEMO_EMAIL, ...details }));
  ok(await db().from("profiles").upsert({ id: user!.id, factory_id: FACTORY_ID, seller_id: shopId(DEMO_SELLER_ID) }));
  // Photos taken with the shared account do not stay behind.
  const scans = ok(await db().from("scans").delete().eq("user_id", user!.id).select("photo_path")) ?? [];
  if (scans.length) ok(await db().storage.from("part-photos").remove(scans.map((s) => s.photo_path)));
}

console.log(`Ready: ${PARTS.length} parts, ${SELLERS.length} shops, ${INVENTORY.length} stock rows, ${MACHINES.length} machines, ${HISTORY.length} past requests in the region. Demo login: ${password ? "on" : "off (set DEMO_PASSWORD to switch it on)"}.`);
