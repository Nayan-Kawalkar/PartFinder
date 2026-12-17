import assert from "node:assert/strict";
import { test } from "node:test";
import type { Part } from "@/lib/types";
import { loadCatalogue } from "../ai/catalogue";
import { checkSubstitute, findSubstitutes } from "../ai/substitutes";

const get = async (id: string) => (await loadCatalogue()).find((p) => p.id === id)!;
const idsFor = async (id: string) => findSubstitutes(await get(id), await loadCatalogue()).map((s) => s.part.id);
const withSpecs = (p: Part, specs: Part["specs"]): Part => ({ ...p, id: "x", specs: { ...p.specs, ...specs } });

test("bearings: only the same size, and a different seal is a warning", async () => {
  const subs = findSubstitutes(await get("p-6205-skf"), await loadCatalogue());
  assert.deepEqual(subs.map((s) => s.part.id).sort(), ["p-6205-ntn", "p-6205zz-fag"]);
  const zz = subs.find((s) => s.part.id === "p-6205zz-fag")!;
  assert.deepEqual(zz.matchReasons.slice(0, 3), ["Bore 25 mm", "Outer diameter 52 mm", "Width 15 mm"]);
  assert.deepEqual(zz.warnings, ["Different seal: ZZ instead of 2RS"]);
});

test("bearings: a lower load rating is a warning", async () => {
  const ntn = checkSubstitute(await get("p-6205-skf"), await get("p-6205-ntn"))!;
  assert.deepEqual(ntn.warnings, ["Lower load rating: 14 kN instead of 14.8 kN"]);
});

test("contactors: never another coil voltage, never a lower current", async () => {
  assert.deepEqual((await idsFor("p-lc1d25")).sort(), ["p-3rt2026", "p-lc1d32"]);
  assert.deepEqual(await idsFor("p-lc1d32"), []); // a 25 A contactor cannot replace a 32 A one
  assert.deepEqual(await idsFor("p-lc1d25m7"), []); // the only 220 V coil
});

test("belts: same section, length within 1%", async () => {
  const b52 = await get("p-b52-fenner");
  assert.deepEqual(await idsFor("p-b52-fenner"), ["p-b52-pix"]); // B-53 is 1.9% longer
  assert.ok(checkSubstitute(b52, withSpecs(b52, { length_mm: 1334 })));
  assert.equal(checkSubstitute(b52, withSpecs(b52, { length_mm: 1335 })), null);
  assert.equal(checkSubstitute(b52, withSpecs(b52, { section: "A" })), null);
});

test("a missing must-have spec is a fail on either side", async () => {
  const p = await get("p-6205-skf");
  const noWidth: Part = { ...p, id: "x", specs: Object.fromEntries(Object.entries(p.specs).filter(([k]) => k !== "width_mm")) };
  assert.equal(checkSubstitute(p, noWidth), null);
  assert.equal(checkSubstitute(noWidth, p), null);
});

test("part types without agreed rules get no suggestions", async () => {
  assert.deepEqual(await idsFor("p-mcb-c16"), []);
});
