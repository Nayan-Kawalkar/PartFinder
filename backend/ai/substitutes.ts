import type { Category, Part, Substitute } from "@/lib/types";

// AI_ML.md section 5. Fixed rules, no AI, so every suggestion can be explained.
// `must` rules decide if a part is safe to suggest. `warn` rules only add a warning the engineer sees.
type Test = "same" | "same or higher" | "within 1%";
interface Rule { key: string; label: string; unit?: string; test: Test; warn?: string }

const RULES: Partial<Record<Category, Rule[]>> = {
  ball_bearing: [
    { key: "inner_dia_mm", label: "Bore", unit: " mm", test: "same" },
    { key: "outer_dia_mm", label: "Outer diameter", unit: " mm", test: "same" },
    { key: "width_mm", label: "Width", unit: " mm", test: "same" },
    { key: "seal_type", label: "Seal", test: "same", warn: "Different seal" },
    { key: "dynamic_load_kn", label: "Dynamic load", unit: " kN", test: "same or higher", warn: "Lower load rating" },
  ],
  v_belt: [
    { key: "section", label: "Section", test: "same" },
    { key: "length_mm", label: "Length", unit: " mm", test: "within 1%" },
  ],
  contactor: [
    { key: "coil_voltage", label: "Coil voltage", test: "same" },
    { key: "poles", label: "Poles", test: "same" },
    { key: "rated_current_a", label: "Rated current", unit: " A", test: "same or higher" },
    { key: "aux_contacts", label: "Aux. contacts", test: "same", warn: "Different auxiliary contacts" },
  ],
};

const PASS: Record<Test, (wanted: string | number, other: string | number) => boolean> = {
  "same": (a, b) => a === b,
  "same or higher": (a, b) => Number(b) >= Number(a),
  "within 1%": (a, b) => Math.abs(Number(b) - Number(a)) <= Number(a) * 0.01,
};

/** Null means "do not suggest this part". A missing spec counts as a fail (BR-6), so a doubt is never shown as a match. */
export function checkSubstitute(wanted: Part, other: Part): Pick<Substitute, "matchReasons" | "warnings"> | null {
  const rules = RULES[wanted.category];
  if (!rules || wanted.id === other.id || wanted.category !== other.category) return null;
  const matchReasons: string[] = [];
  const warnings: string[] = [];
  for (const { key, label, unit = "", test, warn } of rules) {
    const a = wanted.specs[key], b = other.specs[key];
    const show = (v: string | number | undefined) => (v === undefined ? "not known" : `${v}${unit}`);
    if (a !== undefined && b !== undefined && PASS[test](a, b)) matchReasons.push(`${label} ${show(b)}`);
    else if (!warn) return null;
    else warnings.push(`${warn}: ${show(b)} instead of ${show(a)}`);
  }
  return { matchReasons, warnings };
}

/** Every safe replacement for a part, fewest warnings first. Member B: use this in GET /api/search and add the sellers. */
export const findSubstitutes = (wanted: Part, catalogue: Part[]) =>
  catalogue
    .flatMap((part) => { const check = checkSubstitute(wanted, part); return check ? [{ part, ...check }] : []; })
    .sort((a, b) => a.warnings.length - b.warnings.length);
