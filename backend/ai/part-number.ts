import type { Category, Specs } from "@/lib/types";

/** Uppercase, letters and digits only, and O/0 and I/1 treated as the same character. Same rule as the search box. */
export const normalize = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/I/g, "1");

export interface Decoded {
  category: Category;
  /** Equal for two numbers that mean the same thing, such as 6205-2RS and 6205LLU. */
  key: string;
  /** The size without its variant: 6205, whatever the seal. */
  base: string;
  specs: Specs;
}

// Standard metric deep groove sizes: bore, outer diameter, width. A size not listed here is not decoded, never guessed.
const BEARINGS: Record<string, [number, number, number]> = {
  "6000": [10, 26, 8], "6001": [12, 28, 8], "6002": [15, 32, 9], "6003": [17, 35, 10], "6004": [20, 42, 12], "6005": [25, 47, 12], "6006": [30, 55, 13],
  "6007": [35, 62, 14], "6008": [40, 68, 15], "6009": [45, 75, 16], "6010": [50, 80, 16],
  "6200": [10, 30, 9], "6201": [12, 32, 10], "6202": [15, 35, 11], "6203": [17, 40, 12], "6204": [20, 47, 14], "6205": [25, 52, 15], "6206": [30, 62, 16],
  "6207": [35, 72, 17], "6208": [40, 80, 18], "6209": [45, 85, 19], "6210": [50, 90, 20],
  "6300": [10, 35, 11], "6301": [12, 37, 12], "6302": [15, 42, 13], "6303": [17, 47, 14], "6304": [20, 52, 15], "6305": [25, 62, 17], "6306": [30, 72, 19],
  "6307": [35, 80, 21], "6308": [40, 90, 23], "6309": [45, 100, 25], "6310": [50, 110, 27],
};
// Each maker has its own letters for the same seal.
const RUBBER = /^(2RS|2HRS|LLU|DDU|2NSE)/; // SKF and FAG, FAG, NTN, NSK, Nachi
const METAL = /^(ZZ|2Z)/;

function bearing(raw: string): Decoded | null {
  const m = normalize(raw).match(/^(6[023]\d\d)(.*)$/);
  const size = m && BEARINGS[m[1]];
  if (!m || !size) return null;
  const seal = RUBBER.test(m[2]) ? "2RS" : METAL.test(m[2]) ? "ZZ" : null;
  return {
    category: "ball_bearing", base: m[1], key: `${m[1]} ${seal ?? "?"}`,
    specs: { inner_dia_mm: size[0], outer_dia_mm: size[1], width_mm: size[2], ...(seal && { seal_type: seal }) },
  };
}

/** Classical belts are named by section and inside length in inches: B-52 is section B, 52 in = 1321 mm. */
function belt(raw: string): Decoded | null {
  const m = raw.trim().toUpperCase().match(/^([ABCD])[\s-]*(\d{2,3})$/);
  return m && { category: "v_belt", base: `${m[1]}${m[2]}`, key: `${m[1]}${m[2]}`, specs: { section: m[1], length_mm: Math.round(Number(m[2]) * 25.4) } };
}

/** Reads the size straight from a standard part number. No AI, so it is never a guess. */
export const decode = (partNumber: string, category?: Category): Decoded | null =>
  (!category || category === "ball_bearing" ? bearing(partNumber) : null) ?? (!category || category === "v_belt" ? belt(partNumber) : null);

/** Same measure as Postgres pg_trgm, so results stay the same once the catalogue moves to the database. */
export function similarity(a: string, b: string) {
  const grams = (s: string) => new Set(Array.from({ length: s.length + 1 }, (_, i) => `  ${s} `.slice(i, i + 3)));
  const x = grams(a), y = grams(b);
  const shared = [...x].filter((g) => y.has(g)).length;
  return shared / (x.size + y.size - shared);
}
