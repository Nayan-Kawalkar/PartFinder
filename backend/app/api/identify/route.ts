import { AiError } from "../../../ai/errors";
import { identifyPhoto, MAX_BYTES } from "../../../ai/identify";

export const maxDuration = 60;

const fail = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });

/** POST a photo as the form field `image`. Answers with an IdentifyResult (frontend/lib/types.ts). */
export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > MAX_BYTES + 10_000) throw new AiError("IMAGE_TOO_LARGE", "The photo is larger than 4 MB");
    const image = (await request.formData().catch(() => null))?.get("image");
    if (!(image instanceof File) || !image.size) throw new AiError("NO_IMAGE", "Send a photo in the form field `image`");
    return Response.json(await identifyPhoto(Buffer.from(await image.arrayBuffer())));
  } catch (e) {
    if (e instanceof AiError) return fail(e.status, e.code, e.message);
    console.error("[identify]", e);
    return fail(500, "SERVER_ERROR", "Something went wrong");
  }
}
