import { requestsCsv } from "../../../../../frontend/lib/csv";
import { route } from "../../../../lib/http";
import { REQUEST, toRequest, type RequestRow } from "../../../../lib/rows";
import { engineer } from "../../../../lib/session";
import { db, ok } from "../../../../lib/supabase";

/** Every request of this factory as a CSV file, newest first (J4). 1,000 rows is Supabase's limit for one answer. */
export const GET = route(async () => {
  const { factoryId } = await engineer();
  const { data, error } = await db().from("requests").select(REQUEST).eq("factory_id", factoryId).order("created_at", { ascending: false }).limit(1000);
  const csv = requestsCsv(ok({ data: data as unknown as RequestRow[], error }).map(toRequest));
  const day = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="partfinder-requests-${day}.csv"`, "Cache-Control": "private, no-store" },
  });
});
