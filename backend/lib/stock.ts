import type { Part, SellerStock, StockScope, Substitute } from "@/lib/types";
import { loadCatalogue } from "../ai/catalogue";
import { findSubstitutes } from "../ai/substitutes";
import { HttpError, notFound } from "./http";
import { toStock, type StockRow } from "./rows";
import { signedIn } from "./session";
import { db, found, ok } from "./supabase";

export interface Place { id: string; lat: number; lng: number }
export const factoryPlace = async (id: string): Promise<Place> => found(await db().from("factories").select("id, lat, lng").eq("id", id).maybeSingle());

export async function partById(id: string): Promise<Part> {
  const part = (await loadCatalogue()).find((p) => p.id === id);
  if (!part) throw notFound("This part");
  return part;
}

/** Who has this part near the factory, and who has a safe replacement. */
export async function findStock(part: Part, from: Place, radiusM: number): Promise<{ exact: SellerStock[]; substitutes: Substitute[] }> {
  const safe = findSubstitutes(part, await loadCatalogue());
  const rows: StockRow[] = ok(await db().rpc("nearby_stock", { p_parts: [part.id, ...safe.map((s) => s.part.id)], p_lat: from.lat, p_lng: from.lng, p_radius: radiusM, p_factory: from.id }));
  const sellers = (id: string) => rows.filter((r) => r.part_id === id).map(toStock);
  const substitutes = safe
    .map((s) => ({ ...s, sellers: sellers(s.part.id) }))
    .filter((s) => s.sellers.length)
    .sort((a, b) => a.warnings.length - b.warnings.length || a.sellers[0].distanceM - b.sellers[0].distanceM);
  return { exact: sellers(part.id), substitutes };
}

/** Shops that may well have the part but have not listed it. No part means it is not in the catalogue, so every shop is asked. */
export async function shopsToAsk(part: Part | null, from: Place, radiusM: number, listed: Set<string>): Promise<{ id: string; distance_m: number }[]> {
  const rows: { id: string; distance_m: number }[] = ok(await db().rpc("nearby_shops", { p_category: part?.category ?? null, p_lat: from.lat, p_lng: from.lng, p_radius: radiusM }));
  return rows.filter((s) => !listed.has(s.id));
}

/** The signed-in person's own shelf: their shop's stock, or their factory's spares. */
export async function myShelf(scope: StockScope): Promise<string> {
  const user = await signedIn();
  if (scope === "seller" && user.sellerId) return user.sellerId;
  if (scope === "factory" && user.factoryId) return found(await db().from("sellers").select("id").eq("factory_id", user.factoryId).maybeSingle()).id;
  throw new HttpError(403, "WRONG_SIDE", `This login has no ${scope === "seller" ? "shop" : "factory"}`);
}

/** Both shelves, for changing or deleting one row by its id. */
export async function myShelves(): Promise<string[]> {
  const { sellerId, factoryId } = await signedIn();
  const spares = factoryId ? ok(await db().from("sellers").select("id").eq("factory_id", factoryId)) ?? [] : [];
  return [...(sellerId ? [sellerId] : []), ...spares.map((s) => s.id)];
}
