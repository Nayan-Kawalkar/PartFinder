import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import { z } from "zod";
import { AiError } from "../ai/errors";
import { askAboutPhoto } from "../ai/gemini";

// A stand-in for Google on this computer. `reply` decides what each model does: an answer, a status code, or "silent".
type Reply = { text: string } | { status: number; message: string } | "silent";
let reply: (model: string) => Reply;
let asked: string[] = [];
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c)).on("end", () => {
    const { model } = JSON.parse(body) as { model: string };
    asked.push(model);
    const r = reply(model);
    if (r === "silent") return;
    res.writeHead("status" in r ? r.status : 200, { "content-type": "application/json" });
    res.end(JSON.stringify("status" in r ? { error: { code: r.status, message: r.message } } : { id: "x", status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: r.text }] }] }));
  });
});
const MAIN = "gemini-3.5-flash-lite", BACKUP = "gemini-3.1-flash-lite";
const ok = (from: string): Reply => ({ text: JSON.stringify({ from }) });
const ask = (backupAfterMs = 5000) => askAboutPhoto("", { data: Buffer.from("x"), mimeType: "image/jpeg" }, z.object({ from: z.string() }), backupAfterMs);
const code = (expected: string) => (e: unknown) => e instanceof AiError && e.code === expected;

before(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.GEMINI_API_KEY = "test-only";
  process.env.GOOGLE_GEMINI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { asked = []; });

test("a quick answer needs one request", async () => {
  reply = ok;
  assert.deepEqual(await ask(), { from: MAIN });
  assert.deepEqual(asked, [MAIN]);
});

test("a busy model is replaced by the backup at once", async () => {
  reply = (m) => (m === MAIN ? { status: 503, message: "high demand" } : ok(m));
  assert.deepEqual(await ask(), { from: BACKUP });
});

test("a slow model does not hold up the answer", async () => {
  reply = (m) => (m === MAIN ? "silent" : ok(m));
  assert.deepEqual(await ask(50), { from: BACKUP });
});

test("a broken answer also goes to the backup", async () => {
  reply = (m) => (m === MAIN ? { text: "{not json" } : ok(m));
  assert.deepEqual(await ask(), { from: BACKUP });
});

test("when both are busy the app is told so", async () => {
  reply = () => ({ status: 429, message: "quota" });
  await assert.rejects(ask(), code("AI_BUSY"));
  assert.deepEqual(asked, [MAIN, BACKUP]);
});

test("a refused key or photo is reported, without a second try", async () => {
  reply = () => ({ status: 400, message: "API key not valid" });
  await assert.rejects(ask(), code("AI_NOT_SET_UP"));
  reply = () => ({ status: 400, message: "Unable to process input image" });
  await assert.rejects(ask(), code("BAD_IMAGE"));
  assert.deepEqual(asked, [MAIN, MAIN]);
});
