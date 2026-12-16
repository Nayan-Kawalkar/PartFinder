import type { SampleId } from "@/lib/types";

// Real photos for the demo. Anything left out keeps its drawing.
// 1. Take the photo yourself. Photos from Google or a brand's website are usually copyrighted.
// 2. Shrink it to about 1024 px wide and save it as a .jpg in public/parts or public/samples.
// 3. Add one line below.
// With the real backend, part photos come from parts.image_url instead.

/** Catalogue photo for a part, by its id in mocks/data.ts. Example: "p-6205-skf": "/parts/skf-6205-2rs.jpg" */
export const PART_PHOTOS: Record<string, string> = {};

/** Photo used by a sample on the scan page. Example: bearing: "/samples/bearing.jpg" */
export const SAMPLE_PHOTOS: Partial<Record<SampleId, string>> = {};
