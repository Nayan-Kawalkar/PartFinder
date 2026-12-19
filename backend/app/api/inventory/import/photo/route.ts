import { loadCatalogue } from "../../../../../ai/catalogue";
import { AiError } from "../../../../../ai/errors";
import { MAX_BYTES } from "../../../../../ai/identify";
import { countPhoto } from "../../../../../ai/memory";
import { previewRegisterPhoto } from "../../../../../ai/sheet";
import { route } from "../../../../../lib/http";
import { scope } from "../../../../../lib/schemas";
import { signedIn } from "../../../../../lib/session";
import { myShelf } from "../../../../../lib/stock";

export const maxDuration = 60;

/** A photo of a stock register page as the field `image` (I2). Answers with the same review table as a sheet. Saves nothing. */
export const POST = route(async (request) => {
  const user = await signedIn();
  if (Number(request.headers.get("content-length")) > MAX_BYTES + 10_000) throw new AiError("IMAGE_TOO_LARGE", "The photo is larger than 4 MB");
  const form = await request.formData().catch(() => null);
  const side = scope.parse(form?.get("scope"));
  await myShelf(side);
  const image = form?.get("image");
  if (!(image instanceof File) || !image.size) throw new AiError("NO_IMAGE", "Send a photo in the form field `image`");
  await countPhoto(user.id);
  return previewRegisterPhoto(Buffer.from(await image.arrayBuffer()), side === "factory" ? "used" : "new", await loadCatalogue());
});
