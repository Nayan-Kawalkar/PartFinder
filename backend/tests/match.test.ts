import assert from "node:assert/strict";
import { before, test } from "node:test";
import type { Part } from "@/lib/types";
import { loadCatalogue } from "../ai/catalogue";
import { matchReading } from "../ai/match";
import { decode, normalize, similarity } from "../ai/part-number";
import type { Reading, ReadingCandidate } from "../ai/schema";

let catalogue: Part[] = [];
before(async () => { catalogue = await loadCatalogue(); });

const read = (text: string[], c: Partial<ReadingCandidate>, more: Partial<ReadingCandidate>[] = []): Reading => ({
  image_quality: "good", visible_text: text,
  candidates: [c, ...more].map((x) => ({ category: "ball_bearing", name: "Ball bearing", brand: null, part_number: null, specs: [], confidence: 0.95, ...x })),
});
const match = (...args: Parameters<typeof read>) => matchReading(read(...args), catalogue);
const ids = (m: ReturnType<typeof match>) => m && [m.best, ...m.alternatives].map((c) => c.partId);

test("a clear nameplate is selected", () => {
  const m = match(["SKF", "6205-2RS"], { brand: "SKF", part_number: "6205-2RS" })!;
  assert.equal(m.best.partId, "p-6205-skf");
  assert.ok(m.best.confidence >= 0.85);
  assert.ok(m.alternatives.every((a) => a.confidence < 0.7));
});

test("O and 0, spaces and dashes do not matter", () => {
  assert.equal(match(["SKF 62O5 2RS"], { brand: "SKF", part_number: "62O5 2RS" })!.best.partId, "p-6205-skf");
});

test("the maker's own seal letters find the same bearing", () => {
  for (const pn of ["6205-2RSH", "6205-2RS1/C3"]) assert.equal(match(["SKF", pn], { brand: "SKF", part_number: pn })!.best.partId, "p-6205-skf", pn);
  assert.equal(match(["FAG", "6205-2Z"], { brand: "FAG", part_number: "6205-2Z" })!.best.partId, "p-6205zz-fag");
});

test("another size is never offered, however similar the number looks", () => {
  const m = match(["SKF", "6308-2RS"], { brand: "SKF", part_number: "6308-2RS" })!;
  assert.equal(m.best.partId, null);
  assert.deepEqual([m.best.specs.inner_dia_mm, m.best.specs.outer_dia_mm, m.best.specs.width_mm], [40, 90, 23]);
  assert.ok(!ids(match(["SKF 6206-2RS"], { brand: "SKF", part_number: "6206-2RS" }))!.includes("p-6205-skf"));
});

test("the engineer must choose when the brand is another one", () => {
  const m = match(["NSK", "6205DDU"], { brand: "NSK", part_number: "6205DDU" })!;
  assert.ok(m.best.confidence < 0.7);
});

test("the engineer must choose when the seal letters are missing", () => {
  assert.ok(match(["SKF", "6205"], { brand: "SKF", part_number: "6205" })!.best.confidence < 0.7);
});

test("half a contactor number never picks a coil voltage", () => {
  const m = match(["Schneider", "LC1D25"], { category: "contactor", brand: "Schneider", part_number: "LC1D25" })!;
  assert.deepEqual(ids(m)!.sort(), ["p-lc1d25", "p-lc1d25m7"]);
  assert.ok(m.best.confidence < 0.7);
  assert.equal(match(["Schneider Electric", "LC1D25M7"], { category: "contactor", brand: "Schneider Electric", part_number: "LC1D25M7" })!.best.partId, "p-lc1d25m7");
});

test("a number that is not printed in the photo is not trusted", () => {
  assert.ok(match(["SKF"], { brand: "SKF", part_number: "6205-2RS" })!.best.confidence < 0.7);
});

test("two brands of the same belt are a choice when the brand is not readable", () => {
  const m = match(["B-52"], { category: "v_belt", part_number: "B-52" })!;
  assert.deepEqual(ids(m)!.sort(), ["p-b52-fenner", "p-b52-pix"]);
  assert.ok(m.best.confidence < 0.7);
});

// Seen on a real photo of an RKW 6203 C3: the worn "C3" was read as "2RS" and the maker was missed.
test("a bearing number without a readable maker is never selected", () => {
  const m = match(["6203 2RS", "RKW", "LM"], { part_number: "6203-2RS" })!;
  assert.equal(m.best.partId, "p-6203-skf");
  assert.ok(m.best.confidence < 0.7);
});

test("a number only one maker uses does not need the brand", () => {
  const m = match(["LC1D25BD"], { category: "contactor", part_number: "LC1D25BD" })!;
  assert.equal(m.best.partId, "p-lc1d25");
  assert.ok(m.best.confidence >= 0.85);
});

test("breaking capacity printed in amps is shown in kiloamps", () => {
  const kA = (value: string) => match(["B16"], { category: "mcb", part_number: "B16", specs: [{ key: "breaking_capacity_ka", value }] })!.best.specs.breaking_capacity_ka;
  assert.deepEqual([kA("6000"), kA("10000A"), kA("10 kA")], [6, 10, 10]);
});

test("a breaker needs its series, its rating and the right number of poles", () => {
  const rogy = (text: string[], poles = "3") => match(["ROGY", ...text], { category: "mcb", brand: "ROGY", part_number: text[0], specs: [{ key: "poles", value: poles }] })!.best;
  for (const text of [["JVM16-63", "C16"], ["JVM16-63 C16"]]) {
    assert.equal(rogy(text).partId, "p-mcb-rogy-c16");
    assert.ok(rogy(text).confidence >= 0.85, text.join());
  }
  assert.ok(rogy(["JVM16-63"]).confidence < 0.7, "no rating");
  assert.ok(rogy(["JVM16-63", "C32"]).confidence < 0.7, "another rating");
  assert.ok(rogy(["JVM16-63", "C16"], "1").confidence < 0.7, "another number of poles");
});

test("an open bearing is not confused with a sealed one of the same size", () => {
  assert.ok(match(["ZKL", "6304"], { brand: "ZKL", part_number: "6304" })!.best.confidence >= 0.85);
  assert.ok(match(["ZKL", "6304-2RS"], { brand: "ZKL", part_number: "6304-2RS" })!.best.confidence < 0.7);
});

test("no readable number gives a description, not a guess", () => {
  const m = match([], { specs: [{ key: "inner_dia_mm", value: "25 mm" }, { key: "outer_dia_mm", value: "2 inch" }] })!;
  assert.equal(m.best.partId, null);
  assert.deepEqual(m.best.specs, { inner_dia_mm: 25, outer_dia_mm: 51 });
});

test("something that is not a spare part gives nothing", () => {
  assert.equal(match(["Coca-Cola"], { category: "other", name: "Drink can" }), null);
  assert.equal(matchReading({ image_quality: "good", visible_text: [], candidates: [] }, catalogue), null);
});

test("part number helpers", () => {
  assert.equal(normalize("62o5 2rs"), normalize("6205-2RS"));
  assert.deepEqual(decode("B-52")?.specs, { section: "B", length_mm: 1321 });
  assert.equal(decode("6299"), null);
  assert.equal(similarity("ABC", "ABC"), 1);
  assert.equal(similarity("ABC", "XYZ"), 0);
});

test("decoded sizes agree with every bearing and belt in the catalogue", () => {
  for (const p of catalogue) {
    const d = decode(p.partNumber, p.category);
    if (p.category === "ball_bearing" || p.category === "v_belt") assert.ok(d, p.partNumber);
    for (const [k, v] of Object.entries(d?.specs ?? {})) assert.equal(p.specs[k], v, `${p.partNumber} ${k}`);
  }
});
