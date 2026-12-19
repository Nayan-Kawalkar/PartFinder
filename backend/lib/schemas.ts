import { z } from "zod";

// What the API accepts. Limits from APP_SPEC.md section 7, the same as frontend/lib/validate.ts.
const name = z.string().trim().min(2).max(80);
const CONDITION = z.enum(["new", "used", "refurbished"]);
const qty = z.number().int().min(0).max(100_000);
const price = z.number().int().min(1).max(1_000_000);
const PART_ID = z.string().min(1).max(80);
export const uuid = z.guid();
export const scope = z.enum(["seller", "factory"]);
export const CATEGORY = z.enum(["ball_bearing", "v_belt", "contactor", "mcb", "proximity_sensor", "oil_seal"]);

const place = {
  name, area: name, address: name,
  // The demo numbers are deliberately not real (+91 00000 000xx), and must survive a save.
  phone: z.string().trim().refine((s) => /^\+91([6-9]\d{9}|0{8}\d\d)$/.test(s.replace(/[\s-]/g, "")), "Use +91 and 10 digits"),
  lat: z.number().min(6).max(38), lng: z.number().min(68).max(98), // India
};
export const Factory = z.object({ ...place, contactName: name, downtimeCostPerHour: z.number().int().min(500).max(500_000), typicalWaitHours: z.number().int().min(1).max(720) });
export const Shop = z.object({ ...place, type: z.enum(["dealer", "repair_shop", "factory"]) });
/** Any other role, such as "admin", is refused here. */
export const NewProfile = z.discriminatedUnion("role", [z.object({ role: z.literal("engineer"), factory: Factory }), z.object({ role: z.literal("seller"), seller: Shop })]);

export const radius = z.coerce.number().int().min(1000).max(50_000);
export const NewRequest = z.object({
  partId: PART_ID.nullable(),
  description: z.string().trim().min(5).max(300).optional(),
  photoUrl: z.string().max(200).nullish(),
  machineId: uuid.nullish().catch(null), // an id left over from the demo data
  allowSubstitutes: z.boolean(),
  radiusM: radius,
  breakdownStartedAt: z.iso.datetime(),
}).refine((r) => r.partId || r.description, "Choose a part or describe it");
export const Accept = z.object({ price, etaMinutes: z.union([15, 30, 60, 120].map((n) => z.literal(n))), fulfilment: z.enum(["deliver", "pickup"]), addToStock: z.boolean() });

export const Stock = z.object({ qty, price: price.nullable(), condition: CONDITION, minKeep: qty, availableToOthers: z.boolean() });
export const NewStock = Stock.extend({ scope, partId: PART_ID });
const label = z.string().trim().min(1).max(80);
/** The same part twice is kept once, in its first place. */
export const MachineInput = z.object({ name, model: label, location: label, partIds: z.array(PART_ID).max(50).transform((ids) => [...new Set(ids)]) });
export const Rating = z.object({ stars: z.number().int().min(1).max(5), wrongPart: z.boolean() });
export const ShopChange = z.object({ verified: z.boolean().optional(), hidden: z.boolean().optional() }).refine((c) => c.verified !== undefined || c.hidden !== undefined, "Say what to change");

export const ImportMapping = z.array(z.enum(["name", "partNumber", "brand", "qty", "price", "condition", "ignore"])).max(100);
export const ImportRows = z.object({
  scope,
  rows: z.array(z.object({ raw: z.string().trim().min(1), part: z.object({ id: PART_ID }).nullable(), qty: qty.nullable(), price: price.nullable(), condition: CONDITION })).min(1).max(1000),
});
