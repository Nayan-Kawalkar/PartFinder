import { DEMO_FACTORY_ID, DEMO_SELLER_ID, FACTORY, INVENTORY, MACHINES, PARTS, SELLER_PROFILE, SELLERS, type MockSeller } from "./data";
import type { Factory, IdentifyResult, PartRequest, SellerProfile, SellerResponse, Session, StockInput } from "@/lib/types";

/** Browser-only fake database. Kept in localStorage so an engineer tab and a seller tab stay in sync. */
export interface StockRow extends StockInput {
  id: string;
  owner: string;
  partId: string | null;
  freeText: string | null;
  updatedAt: string;
}
export interface MockRequest extends PartRequest {
  factory: Pick<Factory, "name" | "area" | "address" | "contactName" | "phone" | "lat" | "lng">;
  own: boolean; // sent by the demo factory
  simulate: boolean; // other sellers answer by themselves
  waves?: number; // 2 once the second wave went out (BR-16)
}
export interface MachineRow { id: string; name: string; model: string; location: string; partIds: string[] }
/** What an admin changed about a shop, and its wrong-part flags (J3). */
interface ShopState { verified?: boolean; hidden?: boolean; flags?: number }
export type Shop = MockSeller & { hidden: boolean; flags: number; rating: number | null; ratingCount: number };
interface Db {
  seededAt: number;
  session?: (Session & { demo: boolean; expiresAt: number }) | null;
  factory: Factory;
  seller: SellerProfile;
  inventory: StockRow[];
  requests: MockRequest[];
  identifies: IdentifyResult[];
  machines: MachineRow[];
  shops: Record<string, ShopState>;
}

const KEY = "pf-mock-db-v4"; // raise when the demo parts or stock change, so every browser gets the new ones
const SELLER_OPEN = "pf-seller-open";
const MIN = 60_000;
const HOUR = 60 * MIN;
const listeners = new Set<() => void>();
export const iso = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString();
/** Not crypto.randomUUID: browsers only offer that on https and localhost, so the demo would not open from a phone on the same Wi-Fi. */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return Math.round(12_742_000 * Math.asin(Math.sqrt(h)));
}

const NO_RECORD = { completedOrders: 0, avgResponseMinutes: null };
/**
 * Every shop, with the signed-in seller's own details in place of the seeded ones. A shop set up just now has no track record.
 * The rating is the average of the factories' stars (J3). Two wrong-part flags hide a shop until an admin shows it again.
 */
export function sellers({ seller, shops, requests }: Pick<Db, "seller" | "shops" | "requests">, withHidden = false): Shop[] {
  return SELLERS.map((base): Shop => {
    const s = base.id === DEMO_SELLER_ID ? { ...base, ...seller, ...(!seller.verified && NO_RECORD) } : base;
    const state = shops[s.id] ?? {};
    const stars = requests.flatMap((r) => (r.acceptedSellerId === s.id && r.rating ? [r.rating.stars] : []));
    return {
      ...s, verified: state.verified ?? s.verified, hidden: state.hidden ?? false, flags: state.flags ?? 0, ratingCount: stars.length,
      rating: stars.length ? Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10 : null,
    };
  }).filter((s) => withHidden || !s.hidden);
}

export function makeResponse(s: MockSeller, from: { lat: number; lng: number }, over: Partial<SellerResponse> = {}): SellerResponse {
  return {
    sellerId: s.id, name: s.name, type: s.type, area: s.area, phone: s.phone, lat: s.lat, lng: s.lng, distanceM: distanceM(from, s), kind: "listed",
    status: "notified", offeredPart: null, condition: null, price: null, etaMinutes: null, fulfilment: null, updatedAt: iso(), ...over,
  };
}

function seed(): Db {
  const byId = (id: string) => PARTS.find((p) => p.id === id)!;
  const sellerById = (id: string) => SELLERS.find((s) => s.id === id)!;
  const past = (partId: string, sellerId: string, daysAgo: number, downMin: number, price: number, machineId: string, machineName: string, stars: number): MockRequest => {
    const start = daysAgo * 24 * HOUR;
    return {
      id: newId(), part: byId(partId), description: null, photoUrl: null, machineId, machineName, allowSubstitutes: true, radiusM: 5000, status: "delivered",
      acceptedSellerId: sellerId, breakdownStartedAt: iso(start), createdAt: iso(start - 3 * MIN), acceptedAt: iso(start - 8 * MIN), resolvedAt: iso(start - downMin * MIN),
      responses: [makeResponse(sellerById(sellerId), FACTORY, { status: "accepted", offeredPart: byId(partId), condition: "new", price, etaMinutes: 30, fulfilment: "deliver" })],
      factory: FACTORY, own: true, simulate: false, rating: { stars, wrongPart: false },
    };
  };
  const other = { name: "Hingna Packaging (demo)", area: "Hingna MIDC", address: "Plot 00 (demo), Hingna MIDC", contactName: "Stores desk", phone: "+91 00000 00099", lat: 21.1105, lng: 78.9801 };
  const incoming = (partId: string, kind: "listed" | "ask", minAgo: number, price: number | null): MockRequest => ({
    id: newId(), part: byId(partId), description: null, photoUrl: null, machineId: null, machineName: null, allowSubstitutes: true, radiusM: 5000, status: "open",
    acceptedSellerId: null, breakdownStartedAt: iso((minAgo + 6) * MIN), createdAt: iso(minAgo * MIN), acceptedAt: null, resolvedAt: null,
    responses: [makeResponse(sellerById(DEMO_SELLER_ID), other, { kind, offeredPart: kind === "listed" ? byId(partId) : null, price })],
    factory: other, own: false, simulate: false,
  });
  return {
    seededAt: Date.now(), factory: FACTORY, seller: SELLER_PROFILE, identifies: [], shops: {},
    machines: MACHINES.map((m) => ({ ...m, partIds: [...m.partIds] })),
    inventory: INVENTORY.map(([owner, partId, qty, price, condition, hours, minKeep = 0]) => ({
      id: newId(), owner, partId, freeText: null, qty, price, condition, minKeep,
      availableToOthers: !(owner === DEMO_FACTORY_ID && partId === "p-lc1d25"), updatedAt: iso(hours * HOUR),
    })),
    requests: [
      incoming("p-6206-skf", "listed", 4, 290),
      incoming("p-6203-skf", "ask", 9, null),
      past("p-6206-skf", "s1", 3, 52, 290, "m2", "Granulator", 5),
      past("p-mcb-c16", "s6", 11, 74, 1420, "m2", "Granulator", 4),
      past("p-seal-35", "s1", 19, 41, 95, "m3", "Cooling tower pump", 5),
    ],
  };
}

export function read(): Db {
  const raw = localStorage.getItem(KEY);
  const db = raw ? (JSON.parse(raw) as Db) : null;
  // Reseed weekly so demo stock never ages past the 30-day cut-off.
  if (db && Date.now() - db.seededAt < 7 * 24 * HOUR) return db;
  localStorage.removeItem("pf-mock-db-v3");
  const fresh: Db = { ...seed(), ...(db && { session: db.session, factory: db.factory, seller: db.seller }) };
  localStorage.setItem(KEY, JSON.stringify(fresh));
  return fresh;
}

function save(db: Db) {
  localStorage.setItem(KEY, JSON.stringify(db));
  listeners.forEach((l) => l());
}

export function mutate<T>(fn: (db: Db) => T): T {
  const db = read();
  const result = fn(db);
  save(db);
  return result;
}

/** Back to the seeded data. Signs out anyone who is not on the demo account, because their setup is gone. */
export function resetDemo() {
  const { session } = read();
  save({ ...seed(), session: session?.demo ? session : null });
}

const DAY = 24 * HOUR;
export const startSession = (s: Session, demo = false) =>
  mutate((db) => {
    db.session = { ...s, demo, expiresAt: Date.now() + 30 * DAY };
  });

/** One demo login with both sides, so an engineer tab and a seller tab can be open in the same browser. */
export function signInDemo() {
  const old = read().session;
  if (!old?.demo) mutate((db) => Object.assign(db, { factory: FACTORY, seller: SELLER_PROFILE }));
  // An admin too, so the admin page can be shown with the demo data. With the real API only ADMIN_EMAILS are.
  startSession({ name: "Demo account", email: null, factoryId: DEMO_FACTORY_ID, sellerId: DEMO_SELLER_ID, admin: true }, true);
}

export function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  listeners.add(cb);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** While a seller tab is open, simulated sellers leave the Accept to the person using it. */
export function keepSellerOpen() {
  const beat = () => localStorage.setItem(SELLER_OPEN, String(Date.now()));
  const stop = () => localStorage.removeItem(SELLER_OPEN);
  beat();
  const id = setInterval(beat, 2000);
  window.addEventListener("pagehide", stop);
  return () => {
    clearInterval(id);
    stop();
    window.removeEventListener("pagehide", stop);
  };
}

/** Plays the other sellers, and expires old requests (BR-4). Called every second. */
export function tick() {
  const db = read();
  const personAtSeller = Date.now() - Number(localStorage.getItem(SELLER_OPEN) ?? 0) < 90_000;
  let changed = false;
  for (const r of db.requests) {
    if (r.status !== "open") continue;
    const sec = (Date.now() - Date.parse(r.createdAt)) / 1000;
    if (sec > 1800) {
      r.status = "expired";
      changed = true;
      continue;
    }
    if (!r.simulate) continue;
    const others = r.responses.filter((x) => x.sellerId !== DEMO_SELLER_ID);
    others.forEach((x, i) => {
      const next = x.status === "notified" && sec > 2 + i * 1.4 ? "viewed" : x.status === "viewed" && x.kind === "ask" && i % 2 === 1 && sec > 6 + i * 2 ? "declined" : null;
      if (next) {
        x.status = next;
        x.updatedAt = iso();
        changed = true;
      }
    });
    const demoSeller = r.responses.find((x) => x.sellerId === DEMO_SELLER_ID);
    if (personAtSeller && demoSeller && demoSeller.status !== "declined") continue;
    const winner = others.find((x) => x.kind === "listed") ?? others.find((x) => x.status === "viewed");
    if (!winner || sec < 18) continue;
    Object.assign(winner, {
      status: "accepted", price: winner.price ?? 250, condition: winner.condition ?? "new", offeredPart: winner.offeredPart ?? r.part,
      etaMinutes: 30, fulfilment: "deliver", updatedAt: iso(),
    });
    Object.assign(r, { status: "accepted", acceptedSellerId: winner.sellerId, acceptedAt: iso() });
    changed = true;
  }
  if (changed) save(db);
}
