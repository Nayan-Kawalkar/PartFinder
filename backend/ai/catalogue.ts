import type { Part } from "@/lib/types";
import { PARTS } from "../../frontend/mocks/data";

/** The parts we can match against. Demo data for now. Member B: return the `parts` table here and nothing else changes. */
export async function loadCatalogue(): Promise<Part[]> {
  return PARTS;
}
