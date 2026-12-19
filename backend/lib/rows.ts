import type { AdminShop, Factory, IncomingRequest, InventoryItem, Machine, Part, PartRequest, RequestRating, RequestStatus, SellerProfile, SellerResponse, SellerStock } from "@/lib/types";

// Database rows (snake_case) to the types the app uses. The tables are in supabase/migrations.

export interface PartRow { id: string; name: string; category: Part["category"]; brand: string; part_number: string; specs: Part["specs"]; image_url: string | null }
export const toPart = (r: PartRow): Part => ({ id: r.id, name: r.name, category: r.category, brand: r.brand, partNumber: r.part_number, specs: r.specs, imageUrl: r.image_url });

interface PlaceRow { name: string; area: string; address: string; phone: string; lat: number; lng: number }
export interface FactoryRow extends PlaceRow { contact_name: string; downtime_cost_per_hour: number; typical_wait_hours: number }
export const toFactory = (r: FactoryRow): Factory => ({
  name: r.name, area: r.area, address: r.address, contactName: r.contact_name, phone: r.phone, lat: r.lat, lng: r.lng,
  downtimeCostPerHour: r.downtime_cost_per_hour, typicalWaitHours: r.typical_wait_hours,
});
export const fromFactory = (f: Factory): FactoryRow => ({
  name: f.name, area: f.area, address: f.address, contact_name: f.contactName, phone: f.phone, lat: f.lat, lng: f.lng,
  downtime_cost_per_hour: f.downtimeCostPerHour, typical_wait_hours: f.typicalWaitHours,
});

export interface ShopRow extends PlaceRow { id: string; type: SellerProfile["type"]; verified: boolean; telegram_chat_id?: number | null }
export const toShop = (r: ShopRow): SellerProfile => ({
  name: r.name, type: r.type, area: r.area, address: r.address, phone: r.phone, lat: r.lat, lng: r.lng, verified: r.verified,
  telegramConnected: r.telegram_chat_id != null, // the chat id itself never leaves the server
});

/** One row of the database function nearby_stock. */
export interface StockRow extends Omit<ShopRow, "id" | "address"> {
  part_id: string; qty: number; price: number | null; condition: SellerStock["condition"]; updated_at: string; distance_m: number;
  seller_id: string; factory_id: string | null; completed_orders: number; avg_response_minutes: number | null; rating: number | string | null;
}
/** Postgres numbers with decimals can arrive as text. */
const decimal = (n: number | string | null) => (n === null ? null : Number(n));
export const toStock = (r: StockRow): SellerStock => ({
  sellerId: r.seller_id, name: r.name, type: r.type, verified: r.verified, completedOrders: r.completed_orders, avgResponseMinutes: r.avg_response_minutes,
  area: r.area, distanceM: r.distance_m, qty: r.qty, price: r.price, condition: r.condition, lat: r.lat, lng: r.lng, phone: r.phone, updatedAt: r.updated_at,
  callOnly: r.factory_id !== null, rating: decimal(r.rating),
});

export interface InventoryRow { id: string; part: PartRow | null; free_text: string | null; qty: number; price: number | null; condition: InventoryItem["condition"]; min_keep: number; available_to_others: boolean; updated_at: string }
export const toInventory = (r: InventoryRow): InventoryItem => ({
  id: r.id, part: r.part && toPart(r.part), freeText: r.free_text, qty: r.qty, price: r.price, condition: r.condition,
  minKeep: r.min_keep, availableToOthers: r.available_to_others, updatedAt: r.updated_at,
});

interface AnswerRow {
  seller_id: string; kind: SellerResponse["kind"]; status: SellerResponse["status"]; offered: PartRow | null; condition: SellerResponse["condition"];
  price: number | null; eta_minutes: number | null; fulfilment: SellerResponse["fulfilment"]; distance_m: number; updated_at: string; wave: number;
}
interface RatingRow { stars: number; wrong_part: boolean }
interface BaseRequestRow {
  id: string; status: RequestStatus; part: PartRow | null; description: string | null; photo_id: string | null;
  accepted_seller_id: string | null; breakdown_started_at: string; created_at: string;
}
export interface RequestRow extends BaseRequestRow {
  machine_id: string | null; machine: { name: string } | null; allow_substitutes: boolean; radius_m: number;
  accepted_at: string | null; resolved_at: string | null; responses: (AnswerRow & { seller: ShopRow })[]; waves: number;
  rating: RatingRow | RatingRow[] | null; // one-to-one, but older PostgREST versions send a list
}
export interface IncomingRow extends AnswerRow { request: BaseRequestRow & { factory: FactoryRow } }

// Names the link to follow, because some tables are linked in more than one way.
export const REQUEST = `*, part:parts!requests_part_id_fkey(*), machine:machines!requests_machine_id_fkey(name),
  responses!responses_request_id_fkey(*, seller:sellers!responses_seller_id_fkey(*), offered:parts!responses_offered_part_id_fkey(*)),
  rating:ratings!ratings_request_id_fkey(stars, wrong_part)`;
export const INCOMING = `*, offered:parts!responses_offered_part_id_fkey(*),
  request:requests!responses_request_id_fkey(*, part:parts!requests_part_id_fkey(*), factory:factories!requests_factory_id_fkey(*))`;

/** The address of a scanned photo. It stays the same, so the picture does not flicker when the page refreshes. app/api/photo checks who may see it. */
export const photoUrl = (scanId: string | null) => scanId && `/api/photo/${scanId}`;
export const photoId = (url: string | null | undefined) => url?.match(/^\/api\/photo\/([0-9a-f-]{36})$/)?.[1] ?? null;

const HALF_HOUR = 30 * 60_000;
/** An unanswered request is over after 30 minutes (BR-4). Worked out on reading, so no timer has to run. */
export const statusOf = (r: Pick<BaseRequestRow, "status" | "created_at">): RequestStatus =>
  r.status === "open" && Date.now() - Date.parse(r.created_at) >= HALF_HOUR ? "expired" : r.status;

const toRating = (r: RequestRow["rating"]): RequestRating | null => {
  const one = Array.isArray(r) ? r[0] : r;
  return one ? { stars: one.stars, wrongPart: one.wrong_part } : null;
};

export const toRequest = (r: RequestRow): PartRequest => ({
  id: r.id, part: r.part && toPart(r.part), description: r.description, photoUrl: photoUrl(r.photo_id), machineId: r.machine_id, machineName: r.machine?.name ?? null,
  allowSubstitutes: r.allow_substitutes, radiusM: r.radius_m, status: statusOf(r), acceptedSellerId: r.accepted_seller_id,
  breakdownStartedAt: r.breakdown_started_at, createdAt: r.created_at, acceptedAt: r.accepted_at, resolvedAt: r.resolved_at,
  responses: r.responses
    .map((a): SellerResponse => ({
      sellerId: a.seller_id, name: a.seller.name, type: a.seller.type, area: a.seller.area, phone: a.seller.phone, lat: a.seller.lat, lng: a.seller.lng,
      distanceM: a.distance_m, kind: a.kind, status: a.status, offeredPart: a.offered && toPart(a.offered), condition: a.condition,
      price: a.price, etaMinutes: a.eta_minutes, fulfilment: a.fulfilment, updatedAt: a.updated_at, wave: a.wave,
    }))
    .sort((a, b) => (a.wave ?? 1) - (b.wave ?? 1) || Number(a.kind === "ask") - Number(b.kind === "ask") || a.distanceM - b.distanceM),
  rating: toRating(r.rating),
});

export function toIncoming(a: IncomingRow): IncomingRequest {
  const { request: r } = a;
  const f = r.factory;
  const status = statusOf(r);
  let state: IncomingRequest["state"] = "new";
  if (status === "cancelled" || status === "expired") state = "closed";
  else if (r.accepted_seller_id === a.seller_id) state = status === "delivered" ? "delivered" : "won";
  else if (a.status === "declined") state = "declined";
  else if (status !== "open") state = "taken";
  return {
    id: r.id, kind: a.kind, part: r.part && toPart(r.part), offeredPart: a.offered && toPart(a.offered), description: r.description,
    photoUrl: r.part ? null : photoUrl(r.photo_id), area: f.area, distanceM: a.distance_m, breakdownStartedAt: r.breakdown_started_at, createdAt: r.created_at,
    state, price: a.price, etaMinutes: a.eta_minutes, fulfilment: a.fulfilment,
    // Only the winner learns where to go and whom to call (BR-12).
    delivery: state === "won" || state === "delivered" ? { factoryName: f.name, address: f.address, contactName: f.contact_name, phone: f.phone, lat: f.lat, lng: f.lng } : null,
  };
}

export interface MachineRow { id: string; name: string; model: string; location: string; machine_parts: { position: number; part: PartRow }[] }
export const MACHINE = "id, name, model, location, machine_parts!machine_parts_machine_id_fkey(position, part:parts!machine_parts_part_id_fkey(*))";
export const toMachine = ({ machine_parts, ...m }: MachineRow): Machine => ({ ...m, parts: machine_parts.sort((a, b) => a.position - b.position).map((p) => toPart(p.part)) });

export interface AdminShopRow extends ShopRow {
  hidden: boolean; wrong_part_flags: number; rating: number | string | null; rating_count: number; completed_orders: number; created_at: string;
}
export const toAdminShop = (r: AdminShopRow): AdminShop => ({
  id: r.id, name: r.name, type: r.type, area: r.area, phone: r.phone, verified: r.verified, hidden: r.hidden, wrongPartFlags: r.wrong_part_flags,
  rating: decimal(r.rating), ratingCount: r.rating_count, completedOrders: r.completed_orders, createdAt: r.created_at,
});
