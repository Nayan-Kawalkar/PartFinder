import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { AiError } from "./errors";

// Measured on the free tier on 2026-12-17 with one test photo: 3.5 Flash-Lite 3 s, 3.1 Flash-Lite 5 s, 4 Hydrogen 11 s, 3.8 Flash over 60 s.
export const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
/** Asked when the first model fails or is slow, because a busy model usually stays busy for a while. */
const BACKUP_MODEL = process.env.GEMINI_BACKUP_MODEL || "gemini-3.1-flash-lite";
const TIMEOUT_MS = 15_000;
/** Most answers take 1 to 5 seconds. After this, ask the backup too and use whichever answers first. */
const BACKUP_AFTER_MS = 5_000;

const statusOf = (e: unknown) => (typeof e === "object" && e !== null && "status" in e && typeof e.status === "number" ? e.status : null);

type Input = { type: "image"; data: string; mime_type: string } | { type: "text"; text: string };

async function once<T>(model: string, system: string, input: Input[], schema: z.ZodType<T>, apiKey: string, signal: AbortSignal, timeout: number): Promise<T> {
  const ai = new GoogleGenAI({ apiKey });
  const answer = await ai.interactions.create(
    {
      model,
      system_instruction: system,
      input,
      response_format: { type: "text", mime_type: "application/json", schema: z.toJSONSchema(schema) as Record<string, unknown> },
      generation_config: { thinking_level: "low" },
      store: false, // do not keep the photo on Google's side for later retrieval
    },
    { timeout, maxRetries: 0, signal },
  );
  return schema.parse(JSON.parse(answer.output_text ?? ""));
}

interface Options {
  /** After this long, ask the backup model too and use whichever answers first. */
  backupAfterMs?: number;
  timeoutMs?: number;
}

/** Sends a photo to Gemini and returns checked JSON. `question` says what to do with it. */
export const askAboutPhoto = <T>(system: string, image: { data: Buffer; mimeType: string }, schema: z.ZodType<T>, backupAfterMs = BACKUP_AFTER_MS, question = "Identify the part in this photo.", timeoutMs = TIMEOUT_MS) =>
  ask(system, [{ type: "image", data: image.data.toString("base64"), mime_type: image.mimeType }, { type: "text", text: question }], schema, { backupAfterMs, timeoutMs });

/** Sends text to Gemini and returns checked JSON. */
export const askAboutText = <T>(system: string, text: string, schema: z.ZodType<T>, options: Options = {}) => ask(system, [{ type: "text", text }], schema, options);

async function ask<T>(system: string, input: Input[], schema: z.ZodType<T>, { backupAfterMs = BACKUP_AFTER_MS, timeoutMs = TIMEOUT_MS }: Options): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new AiError("AI_NOT_SET_UP", "GEMINI_API_KEY is missing");
  const stop = new AbortController();

  const one = async (model: string): Promise<T> => {
    const started = Date.now();
    try {
      const result = await once(model, system, input, schema, apiKey, stop.signal, timeoutMs);
      console.info(`[ai] ${model} ok ${Date.now() - started}ms`);
      return result;
    } catch (e) {
      const status = statusOf(e);
      // Only the status and type. Never the photo, the answer or the key.
      if (!stop.signal.aborted) console.warn(`[ai] ${model} failed ${Date.now() - started}ms status=${status ?? "none"} ${e instanceof Error ? e.name : ""}`);
      // Google answers 400 both for a wrong key and for a photo it cannot open.
      if (status === 400 && !/key|model|schema/i.test(String(e))) throw new AiError("BAD_IMAGE", "Gemini could not open the photo");
      if (status && status < 500 && status !== 408 && status !== 429) throw new AiError("AI_NOT_SET_UP", "Gemini refused the request. Check the key and the model name");
      throw e;
    }
  };

  let timer: NodeJS.Timeout | undefined;
  try {
    const main = one(MODEL);
    const slow = new Promise<"slow">((resolve) => { timer = setTimeout(resolve, backupAfterMs, "slow"); });
    const first = await Promise.race([main.catch((e: unknown) => { if (e instanceof AiError) throw e; return "failed" as const; }), slow]);
    if (first !== "slow" && first !== "failed") return first as T;
    return await Promise.any(first === "slow" ? [main, one(BACKUP_MODEL)] : [one(BACKUP_MODEL)]);
  } catch (e) {
    // An AiError says what is wrong, such as a refused key. Anything else means nobody answered.
    const known = [e, ...(e instanceof AggregateError ? e.errors : [])].find((x) => x instanceof AiError);
    throw known ?? new AiError("AI_BUSY", "The AI did not answer");
  } finally {
    clearTimeout(timer);
    stop.abort(); // drop the slower request
  }
}
