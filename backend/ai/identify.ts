import { createHash, randomUUID } from "node:crypto";
import type { Candidate, IdentifyResult, Part } from "@/lib/types";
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

/** Where readings are kept and calls are counted. The database version is in memory.ts. */
export interface Memory {
  get(key: string): Promise<Reading | null>;
  set(key: string, reading: Reading): Promise<void>;
  /** Counts one photo. False = the limit is used up. */
  count(max: number): Promise<boolean>;
}

/** Starts empty whenever the server does. For use without a database. */
export function inMemory(): Memory {
  const readings = new Map<string, Reading>();
  let usage = { day: "", calls: 0 };
  return {
    get: async (key) => readings.get(key) ?? null,
    async set(key, reading) {
      readings.set(key, reading);
      if (readings.size > 300) readings.delete(readings.keys().next().value!);
    },
    async count(max) {
      const day = new Date().toISOString().slice(0, 10);
      if (usage.day !== day) usage = { day, calls: 0 };
      return usage.calls < max && ++usage.calls > 0;
    },
  };
}

const NOTHING: Candidate = { partId: null, name: "", category: "ball_bearing", brand: "", partNumber: "", specs: {}, confidence: 0 };

interface Tools {
  load: () => Promise<Part[]>;
  memory: Memory;
  ask?: (image: { data: Buffer; mimeType: string }) => Promise<Reading>; // replaced in tests
}

/** Photo in, catalogue part out. */
export async function identifyPhoto(data: Buffer, { load, memory, ask = (image) => askAboutPhoto(IDENTIFY_PROMPT, image, ReadingSchema) }: Tools): Promise<IdentifyResult> {
  if (data.length > MAX_BYTES) throw new AiError("IMAGE_TOO_LARGE", "The photo is larger than 4 MB");
  const mimeType = imageType(data);
  if (!mimeType) throw new AiError("BAD_IMAGE", "Send a JPEG, PNG or WebP photo");

  const key = createHash("sha256").update(`${PROMPT_VERSION} ${MODEL} `).update(data).digest("hex");
  let reading = await memory.get(key);
  const source = reading ? "cache" : "gemini";
  if (!reading) {
    // Stops one day's photos from using up the whole free limit. Repeat photos come from the cache and do not count.
    if (!(await memory.count(Number(process.env.AI_DAILY_LIMIT) || 200))) throw new AiError("AI_LIMIT", "The daily photo limit is used up");
    reading = await ask({ data, mimeType });
    await memory.set(key, reading);
  }

  const match = matchReading(reading, await load());
  // A readable number beats a "blurry" verdict: the engineer still confirms it. Without a match there is nothing to show.
  const imageQuality = match?.best.partId ? "good" : match ? reading.image_quality : reading.image_quality === "good" ? "part_not_visible" : reading.image_quality;
  return { identifyId: randomUUID(), best: match?.best ?? NOTHING, alternatives: match?.alternatives ?? [], photoUrl: null, source, imageQuality };
}
