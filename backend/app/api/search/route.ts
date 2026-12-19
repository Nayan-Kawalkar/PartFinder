import type { SearchResult } from "@/lib/types";
import { loadCatalogue } from "../../../ai/catalogue";
import { normalize } from "../../../ai/part-number";
import { logEvent } from "../../../lib/events";
import { route } from "../../../lib/http";
import { radius } from "../../../lib/schemas";
import { engineer, signedIn } from "../../../lib/session";
import { factoryPlace, findStock, partById, shopsToAsk } from "../../../lib/stock";

async function suggest(q: string) {
  const needle = normalize(q);
  if (needle.length < 2) return [];
  return (await loadCatalogue()).filter((p) => normalize(p.brand + p.partNumber + p.brand + p.name).includes(needle)).slice(0, 8);
}

/** `?q=` suggests parts while typing. `?partId=&radius=` finds who has the part near the signed-in factory. */
export const GET = route(async (request) => {
  const query = new URL(request.url).searchParams;
  const q = query.get("q");
  if (q !== null) {
    await signedIn();
    return suggest(q.slice(0, 80));
  }
  const { factoryId, id: userId } = await engineer();
  const radiusM = radius.parse(query.get("radius") ?? 5000);
  const [part, factory] = await Promise.all([partById(query.get("partId") ?? ""), factoryPlace(factoryId)]);
  const { exact, substitutes } = await findStock(part, factory, radiusM);
  const listed = new Set([...exact, ...substitutes.flatMap((s) => s.sellers)].map((s) => s.sellerId));
  const result: SearchResult = {
    part, exact, substitutes,
    askNearbyCount: (await shopsToAsk(part, factory, radiusM, listed)).length,
  };
  await logEvent("search_completed", userId, { part_id: part.id, exact_count: exact.length, substitute_count: substitutes.length, radius: radiusM });
  return result;
});
