import { notFound, route, type WithId } from "../../../../lib/http";
import { signedIn } from "../../../../lib/session";
import { db, found, ok } from "../../../../lib/supabase";

/** A scanned photo, for the person who took it and for the shops that were asked about it. */
export const GET = route<WithId>(async (_, { params }) => {
  const user = await signedIn();
  const { id } = await params;
  const scan = found(await db().from("scans").select("user_id, photo_path").eq("id", id).maybeSingle(), "This photo");
  if (scan.user_id !== user.id) {
    const asked = user.sellerId
      ? ok(await db().from("responses").select("id, request:requests!responses_request_id_fkey!inner(photo_id)").eq("seller_id", user.sellerId).eq("request.photo_id", id).limit(1))
      : null;
    if (!asked?.length) throw notFound("This photo");
  }
  const photo = ok(await db().storage.from("part-photos").download(scan.photo_path)) as Blob;
  return new Response(photo, { headers: { "Content-Type": photo.type, "Cache-Control": "private, max-age=86400, immutable", "X-Content-Type-Options": "nosniff" } });
});
