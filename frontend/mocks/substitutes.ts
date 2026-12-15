import { specLabel, specValue } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Category, Part } from "@/lib/types";

// Stand-in for Member B's rule engine (AI_ML.md section 5). Covers the three v1 categories.
type Rule = { key: string; test: "equal" | "gte" | "within1pct"; soft?: boolean };
const RULES: Partial<Record<Category, Rule[]>> = {
  ball_bearing: [
    { key: "inner_dia_mm", test: "equal" }, { key: "outer_dia_mm", test: "equal" }, { key: "width_mm", test: "equal" },
    { key: "seal_type", test: "equal", soft: true }, { key: "dynamic_load_kn", test: "gte", soft: true },
  ],
  v_belt: [{ key: "section", test: "equal" }, { key: "length_mm", test: "within1pct" }],
  contactor: [
    { key: "coil_voltage", test: "equal" }, { key: "rated_current_a", test: "gte" }, { key: "poles", test: "equal" },
    { key: "aux_contacts", test: "equal", soft: true },
  ],
};

export function checkSubstitute(wanted: Part, other: Part) {
  const rules = RULES[wanted.category];
  if (!rules || wanted.id === other.id || wanted.category !== other.category) return null;
  const matchReasons: string[] = [];
  const warnings: string[] = [];
  for (const { key, test, soft } of rules) {
    const a = wanted.specs[key], b = other.specs[key];
    const known = a !== undefined && b !== undefined; // BR-6: a missing spec counts as a fail
    const pass = known && (test === "equal" ? a === b : test === "gte" ? Number(b) >= Number(a) : Math.abs(Number(b) - Number(a)) <= Number(a) * 0.01);
    if (pass) matchReasons.push(`${specLabel(key)} ${specValue(key, b)}`);
    else if (!soft) return null;
    else warnings.push(t("sub.differs", { spec: specLabel(key), other: known ? specValue(key, b) : "?", wanted: known ? specValue(key, a) : "?" }));
  }
  return { matchReasons, warnings };
}
