import assert from "node:assert/strict";
import { test } from "node:test";
import { AiError } from "../ai/errors";
import { demoCatalogue } from "../ai/catalogue";
import { identifyPhoto as identify, inMemory, MAX_BYTES } from "../ai/identify";
import type { Reading } from "../ai/schema";

const jpeg = (name: string) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(name)]);
const bearing: Reading = {
  image_quality: "good", visible_text: ["SKF", "6205-2RS"],
  candidates: [{ category: "ball_bearing", name: "Ball bearing", brand: "SKF", part_number: "6205-2RS", specs: [], confidence: 0.95 }],
};
const memory = inMemory();
const identifyPhoto = (photo: Buffer, ask: () => Promise<Reading>) => identify(photo, { load: demoCatalogue, memory, ask });
const code = (expected: string) => (e: unknown) => e instanceof AiError && e.code === expected;

test("finds the part, and the same photo is not sent twice", async () => {
  let calls = 0;
  const ask = async () => { calls++; return bearing; };
  const first = await identifyPhoto(jpeg("a"), ask);
  const again = await identifyPhoto(jpeg("a"), ask);
  assert.equal(first.best.partId, "p-6205-skf");
  assert.deepEqual([first.source, again.source, calls], ["gemini", "cache", 1]);
  assert.notEqual(first.identifyId, again.identifyId);
});

test("a blurry photo asks for a new one, unless the number was still readable", async () => {
  const blurry = await identifyPhoto(jpeg("b"), async () => ({ ...bearing, image_quality: "blurry", visible_text: [], candidates: [] }));
  assert.equal(blurry.imageQuality, "blurry");
  assert.equal((await identifyPhoto(jpeg("c"), async () => ({ ...bearing, image_quality: "blurry" }))).imageQuality, "good");
});

test("a photo without a spare part says so", async () => {
  const r = await identifyPhoto(jpeg("d"), async () => ({ image_quality: "good", visible_text: [], candidates: [] }));
  assert.equal(r.imageQuality, "part_not_visible");
});

test("files that are not photos, or are too big, never reach the AI", async () => {
  const never = async () => assert.fail("the AI was called");
  await assert.rejects(identifyPhoto(Buffer.from("<html>"), never), code("BAD_IMAGE"));
  await assert.rejects(identifyPhoto(Buffer.concat([jpeg("e"), Buffer.alloc(MAX_BYTES)]), never), code("IMAGE_TOO_LARGE"));
});

test("a failed answer is not saved, so trying again works", async () => {
  await assert.rejects(identifyPhoto(jpeg("f"), async () => { throw new AiError("AI_BUSY", "busy"); }), code("AI_BUSY"));
  assert.equal((await identifyPhoto(jpeg("f"), async () => bearing)).source, "gemini");
});

test("the daily limit stops new photos but not repeats", async () => {
  process.env.AI_DAILY_LIMIT = "1";
  await assert.rejects(identifyPhoto(jpeg("g"), async () => bearing), code("AI_LIMIT"));
  assert.equal((await identifyPhoto(jpeg("a"), async () => bearing)).source, "cache");
  delete process.env.AI_DAILY_LIMIT;
});
