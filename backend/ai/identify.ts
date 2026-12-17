import { createHash, randomUUID } from "node:crypto";
import type { Candidate, IdentifyResult, Part } from "@/lib/types";
import { loadCatalogue } from "./catalogue";
import { AiError } from "./errors";
import { askAboutPhoto, MODEL } from "./gemini";
import { matchReading } from "./match";
import { IDENTIFY_PROMPT, PROMPT_VERSION } from "./prompts";
import { ReadingSchema, type Reading } from "./schema";

export const MAX_BYTES = 4 * 1024 * 1024; // Vercel stops uploads at 4.5 MB

/** Checks the first bytes, because the file name and type can say anything. */
export function imageType(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

// In memory, so both start empty when the server restarts. Member B: move the cache to the `ai_cache` table.
const cache = new Map<string, Reading>();
const CACHE_SIZE = 300;
let usage = { day: "", count: 0 };

/** Stops one day's photos from using up the whole free limit. Repeat photos come from the cache and do not count. */
function countCall() {
  const day = new Date().toISOString().slice(0, 10);
  if (usage.day !== day) usage = { day, count: 0 };
  if (usage.count >= (Number(process.env.AI_DAILY_LIMIT) || 200)) throw new AiError("AI_LIMIT", "The daily photo limit is used up");
  usage.count++;
}

const NOTHING: Candidate = { partId: null, name: "", category: "ball_bearing", brand: "", partNumber: "", specs: {}, confidence: 0 };

/** Photo in, catalogue part out. `ask` and `load` can be replaced in tests. */
export async function identifyPhoto(
  data: Buffer,
  ask: (image: { data: Buffer; mimeType: string }) => Promise<Reading> = (image) => askAboutPhoto(IDENTIFY_PROMPT, image, ReadingSchema),
  load: () => Promise<Part[]> = loadCatalogue,
): Promise<IdentifyResult> {
  if (data.length > MAX_BYTES) throw new AiError("IMAGE_TOO_LARGE", "The photo is larger than 4 MB");
  const mimeType = imageType(data);
  if (!mimeType) throw new AiError("BAD_IMAGE", "Send a JPEG, PNG or WebP photo");

  const key = createHash("sha256").update(`${PROMPT_VERSION} ${MODEL} `).update(data).digest("hex");
  let reading = cache.get(key);
  const source = reading ? "cache" : "gemini";
  if (!reading) {
    countCall();
    reading = await ask({ data, mimeType });
    cache.set(key, reading);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  }

  const match = matchReading(reading, await load());
  // A readable number beats a "blurry" verdict: the engineer still confirms it. Without a match there is nothing to show.
  const imageQuality = match?.best.partId ? "good" : match ? reading.image_quality : reading.image_quality === "good" ? "part_not_visible" : reading.image_quality;
  return { identifyId: randomUUID(), best: match?.best ?? NOTHING, alternatives: match?.alternatives ?? [], photoUrl: null, source, imageQuality };
}
