import { z } from "zod";

export const SPEC_KEYS = [
  "inner_dia_mm", "outer_dia_mm", "width_mm", "seal_type", "section", "length_mm", "coil_voltage", "rated_current_a", "poles", "aux_contacts", "curve",
  "breaking_capacity_ka", "sensing_type", "output", "supply_voltage", "thread", "sensing_range_mm", "shaft_dia_mm", "bore_dia_mm",
] as const;

/** What Gemini must return for a photo. Sent as a JSON schema, then checked again here. */
export const ReadingSchema = z.object({
  image_quality: z.enum(["good", "blurry", "too_dark", "part_not_visible"]),
  visible_text: z.array(z.string()).describe("Every piece of text on the part or its label, exactly as printed"),
  candidates: z.array(z.object({
    category: z.enum(["ball_bearing", "v_belt", "contactor", "mcb", "proximity_sensor", "oil_seal", "other"]),
    name: z.string().describe("Short plain name, for example: Deep groove ball bearing"),
    brand: z.string().nullable(),
    part_number: z.string().nullable().describe("Exactly as printed, or null if you cannot read it"),
    specs: z.array(z.object({ key: z.enum(SPEC_KEYS), value: z.string() })),
    confidence: z.number().min(0).max(1),
  })).max(3),
});

export type Reading = z.infer<typeof ReadingSchema>;
export type ReadingCandidate = Reading["candidates"][number];

/** What Gemini must return for a photo of a stock register page (I2). */
export const RegisterSchema = z.object({
  image_quality: z.enum(["good", "blurry", "too_dark", "no_stock_list"]),
  rows: z.array(z.object({
    text: z.string().describe("The item exactly as written: name, maker and part number"),
    qty: z.number().nullable().describe("Number of pieces, or null if not written or not readable"),
    price: z.number().nullable().describe("Price of one piece in rupees, without symbols, or null"),
    condition: z.enum(["new", "used", "refurbished"]).nullable(),
  })), // no .max(): Gemini refuses long array limits ("too many states"). ai/sheet.ts keeps the first 200.
});
export type RegisterReading = z.infer<typeof RegisterSchema>;

export const COLUMN_FIELDS = ["name", "partNumber", "brand", "qty", "price", "condition", "ignore"] as const;
/** What Gemini must return for the columns of a stock sheet (I1): one field per column, in order. */
export const ColumnsSchema = z.object({ columns: z.array(z.enum(COLUMN_FIELDS)) });
