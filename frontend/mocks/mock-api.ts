import type { AdminShop, Api, Candidate, IdentifyResult, IncomingRequest, MachineInput, Part, PartRequest, SellerResponse, SellerStock, StockScope } from "@/lib/types";
import { requestsCsv } from "@/lib/csv";
import { factoryStats, groupShortage } from "@/lib/stats";
import { normalize, previewLines, previewSheet } from "@/lib/stock-sheet";
import { DEMO_FACTORY_ID, DEMO_SELLER_ID, PARTS, REGION_FACTORIES, REGION_HISTORY, REGISTER_LINES, SELLERS } from "./data";
import { distanceM, iso, makeResponse, mutate, newId, read, sellers, signInDemo, startSession, type MockRequest, type StockRow } from "./db";
import { checkSubstitute } from "./substitutes";

const DAY = 86_400_000;
const MIN = 60_000;
const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms));
const partById = (id: string | null): Part | null => PARTS.find((p) => p.id === id) ?? null;
const ownerOf = (scope: StockScope) => (scope === "seller" ? DEMO_SELLER_ID : DEMO_FACTORY_ID);

function must<T>(v: T | null | undefined): T {
  if (v == null) throw new Error("Not found");
  return v;
}

/** Sellers who list a part, closest first, honouring minimum-keep (BR-15) and the 30-day cut-off (BR-10). */
function stockFor(partId: string, radiusM: number): SellerStock[] {
  const db = read();
  const shops = sellers(db);
  return db.inventory
    .flatMap((i): SellerStock[] => {
      const s = shops.find((x) => x.id === i.owner);
      const qty = i.qty - i.minKeep;
      if (!s || i.partId !== partId || !i.availableToOthers || qty <= 0 || Date.now() - Date.parse(i.updatedAt) > 30 * DAY) return [];
      const d = distanceM(db.factory, s);
      if (d > radiusM) return [];
      return [{
        sellerId: s.id, name: s.name, type: s.type, verified: s.verified, completedOrders: s.completedOrders, avgResponseMinutes: s.avgResponseMinutes,
        area: s.area, distanceM: d, qty, price: i.price, condition: i.condition, lat: s.lat, lng: s.lng, phone: s.phone, updatedAt: i.updatedAt, rating: s.rating,
      }];
    })
    .sort((a, b) => a.distanceM - b.distanceM || (a.price ?? Infinity) - (b.price ?? Infinity));
}

const substitutesFor = (part: Part, radiusM: number) =>
  PARTS.flatMap((p) => {
    const check = checkSubstitute(part, p);
    const sellers = check ? stockFor(p.id, radiusM) : [];
    return check && sellers.length ? [{ part: p, ...check, sellers }] : [];
  }).sort((a, b) => a.warnings.length - b.warnings.length || a.sellers[0].distanceM - b.sellers[0].distanceM);

function likelyHolders(part: Part | null, radiusM: number, listed: Set<string>) {
  const db = read();
  const { factory } = db;
  return sellers(db).filter((s) => !listed.has(s.id) && (!part || s.categories.includes(part.category)) && distanceM(factory, s) <= radiusM).sort(
    (a, b) => distanceM(factory, a) - distanceM(factory, b),
  );
}

type Db = ReturnType<typeof read>;

/** Who gets an alert: shops listing the part, then substitutes, then nearby shops of that kind. At most 10 (BR-2). */
function alertTargets(db: Db, part: Part | null, radiusM: number, allowSubstitutes: boolean, skip = new Set<string>(), over: Partial<SellerResponse> = {}) {
  const targets = new Map<string, SellerResponse>();
  const shops = sellers(db);
  const add = (s: SellerStock, offeredPart: Part) => {
    const shop = shops.find((x) => x.id === s.sellerId);
    if (shop && !skip.has(s.sellerId) && !targets.has(s.sellerId)) targets.set(s.sellerId, makeResponse(shop, db.factory, { offeredPart, price: s.price, condition: s.condition, ...over }));
  };
  if (part) {
    stockFor(part.id, radiusM).forEach((s) => add(s, part));
    if (allowSubstitutes) substitutesFor(part, radiusM).forEach((x) => x.sellers.forEach((s) => add(s, x.part)));
  }
  likelyHolders(part, radiusM, new Set([...targets.keys(), ...skip])).forEach((s) => targets.set(s.id, makeResponse(s, db.factory, { kind: "ask", ...over })));
  return [...targets.values()].slice(0, 10);
}

/** BR-16: after 10 minutes with no accept, up to 10 more shops. Checked when the factory looks, as on the server. */
function sendDueWaves() {
  const due = (r: MockRequest) => {
    const age = Date.now() - Date.parse(r.createdAt);
    return r.own && r.status === "open" && (r.waves ?? 1) === 1 && age >= 10 * MIN && age < 30 * MIN;
  };
  if (!read().requests.some(due)) return;
  mutate((db) => db.requests.filter(due).forEach((r) => {
    r.waves = 2;
    r.responses.push(...alertTargets(db, r.part, r.radiusM, r.allowSubstitutes, new Set(r.responses.map((x) => x.sellerId)), { wave: 2 }));
  }));
}

function candidate(id: string, confidence: number): Candidate {
  const p = must(partById(id));
  return { partId: p.id, name: p.name, category: p.category, brand: p.brand, partNumber: p.partNumber, specs: p.specs, imageUrl: p.imageUrl, confidence };
}
const SAMPLES: Record<string, [string, number][]> = {
  bearing: [["p-6205-skf", 0.92], ["p-6205zz-fag", 0.61], ["p-6204-skf", 0.34]],
  belt: [["p-b52-fenner", 0.78], ["p-b52-pix", 0.71], ["p-b53-fenner", 0.52]],
  contactor: [["p-lc1d25", 0.58], ["p-lc1d32", 0.55], ["p-lc1d25m7", 0.41]],
};

function toIncoming(r: MockRequest): IncomingRequest | null {
  const mine = r.responses.find((x) => x.sellerId === DEMO_SELLER_ID);
  if (!mine) return null;
  const closed = r.status === "cancelled" || r.status === "expired";
  let state: IncomingRequest["state"] = "new";
  if (closed) state = "closed";
  else if (r.acceptedSellerId === DEMO_SELLER_ID) state = r.status === "delivered" ? "delivered" : "won";
  else if (mine.status === "declined") state = "declined";
  else if (r.status !== "open") state = "taken";
  const f = r.factory;
  return {
    id: r.id, kind: mine.kind, part: r.part, offeredPart: mine.offeredPart, description: r.description, photoUrl: r.part ? null : r.photoUrl, area: f.area, distanceM: mine.distanceM,
    breakdownStartedAt: r.breakdownStartedAt, createdAt: r.createdAt, state, price: mine.price, etaMinutes: mine.etaMinutes, fulfilment: mine.fulfilment,
    delivery: state === "won" || state === "delivered" ? { factoryName: f.name, address: f.address, contactName: f.contactName, phone: f.phone, lat: f.lat, lng: f.lng } : null,
  };
}

function upsertStock(rows: StockRow[], row: Omit<StockRow, "id" | "updatedAt">) {
  const old = row.partId ? rows.find((r) => r.owner === row.owner && r.partId === row.partId) : undefined;
  if (old) Object.assign(old, row, { updatedAt: iso() });
  else rows.unshift({ ...row, id: newId(), updatedAt: iso() });
}

/** Keeps a result so the confirm page can open it by id. */
export function saveIdentify(result: IdentifyResult): IdentifyResult {
  mutate((db) => {
    db.identifies = [result, ...db.identifies].slice(0, 3);
  });
  return result;
}

export const mockApi: Api = {
  async getSession() {
    const { session } = read();
    return session && session.expiresAt > Date.now() ? session : null;
  },
  async signInWithGoogle() {
    await wait(600);
    // No Google here: every sign-in is a sample person using the app for the first time.
    startSession({ name: "Sample user", email: "sample.user@example.com", factoryId: null, sellerId: null });
  },
  async signInDemo() {
    signInDemo();
  },
  async createProfile(input) {
    await wait(500);
    mutate((db) => {
      const session = must(db.session);
      if (input.role === "engineer") {
        db.factory = input.factory;
        session.factoryId = DEMO_FACTORY_ID;
      } else {
        db.seller = { ...input.seller, verified: false, telegramConnected: false }; // A3: unverified until an admin checks
        session.sellerId = DEMO_SELLER_ID;
      }
    });
  },
  async signOut() {
    mutate((db) => {
      db.session = null;
    });
  },

  async identify({ photoUrl, sample }) {
    await wait(1900);
    // The demo cannot really look at a photo, so anything that is not a sample returns the bearing.
    const [best, ...alternatives] = (SAMPLES[sample ?? ""] ?? SAMPLES.bearing).map(([id, c]) => candidate(id, c));
    return saveIdentify({ identifyId: newId(), best, alternatives, photoUrl, source: "cache", imageQuality: sample === "blurry" ? "blurry" : "good" });
  },
  async getIdentify(id) {
    return must(read().identifies.find((r) => r.identifyId === id));
  },
  async autocomplete(q) {
    await wait(120);
    const needle = normalize(q);
    if (needle.length < 2) return [];
    return PARTS.filter((p) => normalize(p.brand + p.partNumber + p.brand + p.name).includes(needle)).slice(0, 8);
  },
  async search({ partId, radiusM }) {
    await wait(450);
    const part = must(partById(partId));
    const exact = stockFor(partId, radiusM);
    const substitutes = substitutesFor(part, radiusM);
    const listed = new Set([...exact, ...substitutes.flatMap((s) => s.sellers)].map((s) => s.sellerId));
    return { part, exact, substitutes, askNearbyCount: likelyHolders(part, radiusM, listed).length };
  },

  async listRequests(): Promise<PartRequest[]> {
    await wait(80);
    sendDueWaves();
    return read().requests.filter((r) => r.own);
  },
  async getRequest(id) {
    sendDueWaves();
    return must(read().requests.find((r) => r.id === id && r.own));
  },
  async createRequest(input) {
    await wait(500);
    const open = input.partId && read().requests.find((r) => r.own && r.part?.id === input.partId && (r.status === "open" || r.status === "accepted"));
    if (open) return { requestId: open.id, notifiedSellers: open.responses.length, existing: true }; // BR-5
    const part = partById(input.partId);
    return mutate((db) => {
      const responses = alertTargets(db, part, input.radiusM, input.allowSubstitutes);
      const request: MockRequest = {
        id: newId(), part, description: input.description ?? null, photoUrl: input.photoUrl ?? null, machineId: input.machineId ?? null,
        machineName: db.machines.find((m) => m.id === input.machineId)?.name ?? null, allowSubstitutes: input.allowSubstitutes, radiusM: input.radiusM,
        status: "open", acceptedSellerId: null, breakdownStartedAt: input.breakdownStartedAt, createdAt: iso(), acceptedAt: null, resolvedAt: null,
        responses, factory: db.factory, own: true, simulate: true,
      };
      db.requests.unshift(request);
      return { requestId: request.id, notifiedSellers: responses.length };
    });
  },
  async cancelRequest(id) {
    mutate((db) => {
      const r = must(db.requests.find((x) => x.id === id));
      if (r.status !== "delivered") Object.assign(r, { status: "cancelled", resolvedAt: iso() });
    });
  },
  async markReceived(id) {
    mutate((db) => {
      const r = must(db.requests.find((x) => x.id === id));
      if (r.status === "accepted") Object.assign(r, { status: "delivered", resolvedAt: iso() });
    });
  },

  async listMachines() {
    return read().machines.map(({ partIds, ...m }) => ({ ...m, parts: partIds.map((id) => must(partById(id))) }));
  },
  async getMachine(id) {
    return must((await mockApi.listMachines()).find((m) => m.id === id));
  },
  async getFactory() {
    return read().factory;
  },
  async saveFactory(f) {
    await wait();
    mutate((db) => {
      db.factory = f;
    });
  },

  async listIncoming() {
    return read()
      .requests.map(toIncoming)
      .filter((r) => r !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async acceptRequest(id, input) {
    await wait(300);
    return mutate((db) => {
      const r = must(db.requests.find((x) => x.id === id));
      const mine = must(r.responses.find((x) => x.sellerId === DEMO_SELLER_ID));
      if (r.status !== "open") {
        mine.status = "too_late"; // BR-3
        return false;
      }
      const offeredPart = mine.offeredPart ?? r.part;
      Object.assign(mine, {
        status: "accepted", price: input.price, etaMinutes: input.etaMinutes, fulfilment: input.fulfilment, offeredPart,
        condition: mine.condition ?? "new", updatedAt: iso(),
      });
      Object.assign(r, { status: "accepted", acceptedSellerId: DEMO_SELLER_ID, acceptedAt: iso() });
      if (input.addToStock && offeredPart) {
        upsertStock(db.inventory, { owner: DEMO_SELLER_ID, partId: offeredPart.id, freeText: null, qty: 1, price: input.price, condition: "new", minKeep: 0, availableToOthers: true });
      }
      return true;
    });
  },
  async declineRequest(id) {
    mutate((db) => {
      const mine = db.requests.find((x) => x.id === id)?.responses.find((x) => x.sellerId === DEMO_SELLER_ID);
      if (mine) Object.assign(mine, { status: "declined", updatedAt: iso() });
    });
  },

  async listInventory(scope) {
    await wait(120);
    return read()
      .inventory.filter((i) => i.owner === ownerOf(scope))
      .map((i) => ({ ...i, part: partById(i.partId) }));
  },
  async addInventory(scope, partId, input) {
    await wait();
    mutate((db) => upsertStock(db.inventory, { owner: ownerOf(scope), partId, freeText: null, ...input }));
  },
  async updateInventory(id, input) {
    mutate((db) => {
      Object.assign(must(db.inventory.find((i) => i.id === id)), input, { updatedAt: iso() });
    });
  },
  async deleteInventory(id) {
    mutate((db) => {
      db.inventory = db.inventory.filter((i) => i.id !== id);
    });
  },
  async previewImport(file, scope, mapping) {
    await wait(mapping ? 150 : 1100);
    return previewSheet(await file.text(), scope === "factory" ? "used" : "new", PARTS, mapping);
  },
  async commitImport(scope, rows) {
    await wait(500);
    mutate((db) =>
      rows.forEach((r) =>
        upsertStock(db.inventory, {
          owner: ownerOf(scope), partId: r.part?.id ?? null, freeText: r.part ? null : r.raw, qty: r.qty ?? 0, price: r.price,
          condition: r.condition, minKeep: 0, availableToOthers: true,
        }),
      ),
    );
  },
  async getSeller() {
    return read().seller;
  },
  async saveSeller(s) {
    await wait();
    mutate((db) => {
      db.seller = s;
    });
  },
  async connectTelegram() {
    await wait();
    mutate((db) => { db.seller.telegramConnected = true; }); // the demo has no bot: it connects at once
    return { url: null };
  },
  async disconnectTelegram() {
    await wait();
    mutate((db) => { db.seller.telegramConnected = false; });
  },

  async createMachine(input) {
    await wait();
    return mutate((db) => {
      const id = newId();
      db.machines.push({ id, ...cleanMachine(input) });
      return { id };
    });
  },
  async updateMachine(id, input) {
    await wait();
    mutate((db) => {
      Object.assign(must(db.machines.find((m) => m.id === id)), cleanMachine(input));
    });
  },
  async deleteMachine(id) {
    mutate((db) => {
      db.machines = db.machines.filter((m) => m.id !== id); // old requests keep the machine's name
    });
  },
  async rateRequest(id, rating) {
    await wait();
    mutate((db) => {
      const r = must(db.requests.find((x) => x.id === id && x.own));
      if (r.status !== "delivered" || r.rating || !r.acceptedSellerId) throw new Error("This request cannot be rated");
      r.rating = rating;
      if (!rating.wrongPart) return;
      const shop = (db.shops[r.acceptedSellerId] ??= {});
      shop.flags = (shop.flags ?? 0) + 1;
      if (shop.flags >= 2) shop.hidden = true;
    });
  },
  async exportRequests() {
    return new Blob([requestsCsv(read().requests.filter((r) => r.own))], { type: "text/csv;charset=utf-8" });
  },
  async previewImportPhoto(_photo, scope) {
    await wait(2400);
    return previewLines(REGISTER_LINES, scope === "factory" ? "used" : "new", PARTS);
  },
  async getStats() {
    const db = read();
    return factoryStats(db.requests.filter((r) => r.own), db.factory);
  },
  async getShortageMap({ days, category }) {
    const db = read();
    const since = Date.now() - days * DAY;
    const rows = [
      ...REGION_HISTORY.map(([f, partId, daysAgo]) => ({ ...REGION_FACTORIES[f], part: partById(partId), at: Date.now() - daysAgo * DAY })),
      ...db.requests.filter((r) => r.own).map((r) => ({ ...db.factory, part: r.part, at: Date.parse(r.createdAt) })),
    ];
    return groupShortage(rows.flatMap((r) => {
      const cat = r.part?.category ?? "other";
      return r.at >= since && (!category || cat === category) ? [{ area: r.area, category: cat, requests: 1, lat: r.lat, lng: r.lng }] : [];
    }));
  },
  async adminListShops() {
    await wait(150);
    const db = read();
    return sellers(db, true)
      .map((s): AdminShop => ({
        id: s.id, name: s.name, type: s.type, area: s.area, phone: s.phone, verified: s.verified, hidden: s.hidden, wrongPartFlags: s.flags,
        rating: s.rating, ratingCount: s.ratingCount, completedOrders: s.completedOrders, createdAt: new Date(db.seededAt).toISOString(),
      }))
      .sort((a, b) => Number(b.hidden) - Number(a.hidden) || Number(a.verified) - Number(b.verified) || a.name.localeCompare(b.name));
  },
  async adminUpdateShop(id, change) {
    await wait();
    mutate((db) => {
      const shop = (db.shops[id] ??= {});
      Object.assign(shop, change);
      if (change.hidden === false) shop.flags = 0; // shown again: the old flags are dealt with
    });
  },
  async adminStats() {
    const db = read();
    const since = Date.now() - 30 * DAY;
    const recent = db.requests.filter((r) => Date.parse(r.createdAt) >= since);
    const shops = sellers(db, true);
    const waits = recent.flatMap((r) => (r.acceptedAt ? [(Date.parse(r.acceptedAt) - Date.parse(r.createdAt)) / MIN] : []));
    return {
      factories: 2 + REGION_FACTORIES.length, shops: SELLERS.length, unverifiedShops: shops.filter((s) => !s.verified).length, hiddenShops: shops.filter((s) => s.hidden).length,
      requests: recent.length, delivered: recent.filter((r) => r.status === "delivered").length,
      avgAcceptMinutes: waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : null,
      events: [], // the demo keeps no event log
    };
  },
};

function cleanMachine(input: MachineInput) {
  return { name: input.name.trim(), model: input.model.trim(), location: input.location.trim(), partIds: [...new Set(input.partIds)].filter((id) => partById(id)) };
}
