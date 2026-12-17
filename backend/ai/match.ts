import type { Candidate, Category, Part, Specs } from "@/lib/types";
import { decode, normalize, similarity } from "./part-number";
import type { Reading, ReadingCandidate } from "./schema";

/** BR-7: below 0.7 the app selects nothing and the engineer must choose. */
const MUST_CHOOSE = 0.69;
const FUZZY = 0.6; // AI_ML.md section 4
const round = (n: number) => Math.round(n * 100) / 100;

/** Splits "LC1D25BD, 24V DC" into pieces so a longer label can still contain an exact part number. */
const pieces = (s: string) => s.split(/[\s,;/]+/).map(normalize).filter(Boolean);

/**
 * How well a printed number fits a catalogue part, 0 to 1.
 * 0.9 and up means it can only be this part. Anything lower leaves room for doubt.
 */
export function numberScore(read: string, part: Part): number {
  const a = normalize(read), b = normalize(part.partNumber);
  if (!a) return 0;
  if (a === b) return 1;
  const x = decode(read, part.category), y = decode(part.partNumber, part.category);
  if (x && y) {
    // Both sizes are known for certain, so never fall through to "looks similar": 6205 and 6206 differ by one digit.
    if (x.base !== y.base) return 0;
    return x.key === y.key && !x.key.endsWith("?") ? 0.95 : 0.6;
  }
  if (pieces(read).includes(b)) return 0.95;
  // Half a number, such as LC1D25 without the coil code. It fits several parts.
  if (a.length >= 5 && b.startsWith(a)) return 0.7;
  const s = similarity(a, b);
  return s > FUZZY ? Math.min(s, 0.85) : 0;
}

/** Breakers print the series and the rating on separate lines: JVM16-63, then C16. Both must be there to know the part. */
function seriesAndRating(read: string, part: Part, visible: string[]) {
  const [series, ...rating] = pieces(part.partNumber), printed = visible.flatMap(pieces);
  return rating.length > 0 && pieces(read)[0] === series && rating.every((p) => printed.includes(p)) ? 0.95 : 0;
}

/** True when the number is really printed in the photo, so a number the AI made up cannot pass. */
function isPrinted(read: string, visible: string[]) {
  const all = normalize(visible.join(""));
  return all.includes(normalize(read)) || pieces(read).every((p) => all.includes(p));
}

const sameBrand = (a: string, b: string) => {
  const x = normalize(a), y = normalize(b);
  return x.includes(y) || y.includes(x);
};

interface Scored { part: Part; score: number; confidence: number; certain: boolean }

function scoreAll(reading: Reading, catalogue: Part[]): Scored[] {
  const best = new Map<string, Scored>();
  for (const c of reading.candidates) {
    if (!c.part_number) continue;
    const printed = isPrinted(c.part_number, reading.visible_text);
    for (const part of catalogue) {
      const number = Math.max(numberScore(c.part_number, part), seriesAndRating(c.part_number, part, reading.visible_text));
      if (!number) continue;
      const brand = !c.brand ? 0.95 : sameBrand(c.brand, part.brand) ? 1 : 0.6;
      const score = number * brand;
      // The same breaker number is sold with 1 to 4 poles.
      const poles = readSpecs(c).poles ?? part.specs.poles;
      const rightPoles = part.category !== "mcb" || poles === part.specs.poles;
      // Many makers print the same bearing and belt numbers, so without a brand such a number cannot single out one part.
      const rightMaker = c.brand ? brand === 1 : !decode(part.partNumber, part.category);
      const row = { part, score, confidence: 0.5 * c.confidence + 0.3 * score + 0.2 * Number(printed), certain: printed && number >= 0.9 && rightMaker && rightPoles };
      const old = best.get(part.id);
      if (!old || row.confidence > old.confidence) best.set(part.id, row);
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score || b.confidence - a.confidence).slice(0, 3);
}

const NUMERIC = /_(mm|a|ka|kn)$|^poles$/;
function readSpecs(c: ReadingCandidate): Specs {
  const specs: Specs = {};
  for (const { key, value } of c.specs) {
    if (!NUMERIC.test(key)) { if (value.trim()) specs[key] = value.trim().toUpperCase().replace(/\s+(?=V?[AD]C$|V$)/g, ""); continue; }
    let n = Number(value.replace(",", ".").match(/\d+(\.\d+)?/)?.[0]);
    if (key.endsWith("_ka") && n >= 1000) n /= 1000; // breakers print 6000 or 10000, in amps
    if (Number.isFinite(n) && n > 0) specs[key] = /\binch|"|\bin\b/i.test(value) && key.endsWith("_mm") ? Math.round(n * 25.4) : n;
  }
  return specs;
}

/** A part we can describe but do not have in the catalogue. The app offers to send the photo to sellers. */
function unknown(c: ReadingCandidate & { category: Category }): Candidate {
  const decoded = c.part_number ? decode(c.part_number, c.category) : null;
  return { partId: null, name: c.name, category: c.category, brand: c.brand ?? "", partNumber: c.part_number ?? "", specs: { ...readSpecs(c), ...decoded?.specs }, confidence: round(c.confidence) };
}

/** Turns the AI's reading into catalogue parts. Returns null when the photo shows nothing we deal in. */
export function matchReading(reading: Reading, catalogue: Part[]): { best: Candidate; alternatives: Candidate[] } | null {
  const scored = scoreAll(reading, catalogue);
  if (!scored.length) {
    const known = reading.candidates.find((c): c is ReadingCandidate & { category: Category } => c.category !== "other");
    return known ? { best: unknown(known), alternatives: [] } : null;
  }
  const [first, second] = scored;
  const clear = first.certain && (!second || first.score - second.score >= 0.02);
  // Anything less than a clear, printed number is capped, so the app never pre-selects a part on a guess.
  const [best, ...alternatives] = scored.map(({ part, confidence }, i): Candidate => {
    const { id, ...rest } = part;
    return { ...rest, partId: id, confidence: round(i === 0 && clear ? confidence : Math.min(confidence, MUST_CHOOSE)) };
  });
  return { best, alternatives };
}
