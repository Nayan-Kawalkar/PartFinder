import { z } from "zod";
import type { ShortageArea } from "@/lib/types";
import { groupShortage, type ShortageRow } from "../../../../../frontend/lib/stats";
import { route } from "../../../../lib/http";
import { CATEGORY } from "../../../../lib/schemas";
import { signedIn } from "../../../../lib/session";
import { db, ok } from "../../../../lib/supabase";

/**
 * Requests per industrial area for the shortage map (G1), across all factories. `?days=30&category=ball_bearing`.
 * Shows only counts per area, never which factory asked.
 */
export const GET = route(async (request): Promise<ShortageArea[]> => {
  await signedIn();
  const query = new URL(request.url).searchParams;
  const days = z.coerce.number().int().min(1).max(365).parse(query.get("days") ?? 30);
  const category = CATEGORY.nullable().parse(query.get("category") || null);
  const rows: ShortageRow[] = ok(await db().rpc("shortage_map", { p_since: new Date(Date.now() - days * 86_400_000).toISOString(), p_category: category })) ?? [];
  return groupShortage(rows);
});
