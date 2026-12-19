import { demoCatalogue, loadCatalogue } from "../../../ai/catalogue";
import { AiError } from "../../../ai/errors";
import { identifyPhoto, imageType, inMemory, MAX_BYTES } from "../../../ai/identify";
import { countPhoto, inDatabase } from "../../../ai/memory";
import { logEvent } from "../../../lib/events";
import { route } from "../../../lib/http";
import { photoUrl } from "../../../lib/rows";
import { currentUser, signedIn } from "../../../lib/session";
import { db, ok } from "../../../lib/supabase";

export const maxDuration = 60;

/** For the app in demo data mode, where nobody has a real login. Saves nothing. Never set it on a public server. */
const open = process.env.AI_WITHOUT_LOGIN === "true";
const openMemory = inMemory();

/** POST a photo as the form field `image`. Answers with an IdentifyResult (frontend/lib/types.ts). */
export const POST = route(async (request) => {
  const user = open ? await currentUser().catch(() => null) : await signedIn();
  if (Number(request.headers.get("content-length")) > MAX_BYTES + 10_000) throw new AiError("IMAGE_TOO_LARGE", "The photo is larger than 4 MB");
  const image = (await request.formData().catch(() => null))?.get("image");
  if (!(image instanceof File) || !image.size) throw new AiError("NO_IMAGE", "Send a photo in the form field `image`");
  const data = Buffer.from(await image.arrayBuffer());
  if (!user) return identifyPhoto(data, { load: demoCatalogue, memory: openMemory });

  await countPhoto(user.id);
  const started = Date.now();
  const result = await identifyPhoto(data, { load: loadCatalogue, memory: inDatabase });
  result.photoUrl = photoUrl(result.identifyId);
  const path = `${user.id}/${result.identifyId}`;
  ok(await db().storage.from("part-photos").upload(path, data, { contentType: imageType(data)! }));
  ok(await db().from("scans").insert({ id: result.identifyId, user_id: user.id, photo_path: path, result }));
  await logEvent("identify_completed", user.id, { confidence: result.best.confidence, source: result.source, latency_ms: Date.now() - started, known_part: !!result.best.partId });
  return result;
});
