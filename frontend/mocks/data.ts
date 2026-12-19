import type { Category, Condition, Factory, Part, SellerProfile, SellerType, Specs } from "@/lib/types";
import { PART_PHOTOS } from "./photos";

// Demo data only. Shops and people are made up, and phone numbers are deliberately not diallable.

const part = (id: string, category: Category, name: string, brand: string, partNumber: string, specs: Specs): Part => ({ id, category, name, brand, partNumber, specs, imageUrl: PART_PHOTOS[id] ?? null });
const bearing = (id: string, brand: string, pn: string, d: number, D: number, w: number, seal: string, load: number) =>
  part(id, "ball_bearing", "Deep groove ball bearing", brand, pn, { inner_dia_mm: d, outer_dia_mm: D, width_mm: w, seal_type: seal, dynamic_load_kn: load });
const belt = (id: string, brand: string, pn: string, section: string, length: number) =>
  part(id, "v_belt", "Classical V-belt", brand, pn, { section, length_mm: length });
const contactor = (id: string, brand: string, pn: string, amps: number, coil: string) =>
  part(id, "contactor", "Power contactor", brand, pn, { coil_voltage: coil, rated_current_a: amps, poles: 3, aux_contacts: "1NO+1NC" });

const BASE_PARTS: Part[] = [
  bearing("p-6205-skf", "SKF", "6205-2RS", 25, 52, 15, "2RS", 14.8),
  bearing("p-6205zz-fag", "FAG", "6205-ZZ", 25, 52, 15, "ZZ", 14.9),
  bearing("p-6205-ntn", "NTN", "6205LLU", 25, 52, 15, "2RS", 14.0),
  bearing("p-6203-skf", "SKF", "6203-2RS", 17, 40, 12, "2RS", 9.95),
  bearing("p-6204-skf", "SKF", "6204-2RS", 20, 47, 14, "2RS", 13.5),
  bearing("p-6206-skf", "SKF", "6206-2RS", 30, 62, 16, "2RS", 20.3),
  bearing("p-6207-fag", "FAG", "6207-ZZ", 35, 72, 17, "ZZ", 27),
  belt("p-b52-fenner", "Fenner", "B-52", "B", 1321),
  belt("p-b52-pix", "PIX", "B52", "B", 1321),
  belt("p-b53-fenner", "Fenner", "B-53", "B", 1346),
  belt("p-a42-fenner", "Fenner", "A-42", "A", 1067),
  contactor("p-lc1d25", "Schneider", "LC1D25BD", 25, "24VDC"),
  contactor("p-lc1d32", "Schneider", "LC1D32BD", 32, "24VDC"),
  contactor("p-3rt2026", "Siemens", "3RT2026-1BB40", 25, "24VDC"),
  contactor("p-lc1d25m7", "Schneider", "LC1D25M7", 25, "220VAC"),
  part("p-mcb-c16", "mcb", "Miniature circuit breaker", "Schneider", "A9F74316", { rated_current_a: 16, curve: "C", poles: 3, breaking_capacity_ka: 10 }),
  part("p-prox-m12", "proximity_sensor", "Inductive proximity sensor", "Omron", "E2E-X5ME1", { sensing_type: "Inductive", output: "NPN NO", supply_voltage: "12-24VDC", thread: "M12", sensing_range_mm: 5 }),
  part("p-seal-35", "oil_seal", "Rotary shaft oil seal", "NOK", "TC-35-52-7", { shaft_dia_mm: 35, bore_dia_mm: 52, width_mm: 7 }),
  // These three match the real photos in public/test-photos.
  bearing("p-6304-zkl", "ZKL", "6304", 20, 52, 15, "Open", 15.9),
  part("p-prox-m18-pf", "proximity_sensor", "Inductive proximity sensor", "Pepperl+Fuchs", "3RG4113-3AG33-PF", { sensing_type: "Inductive", output: "NO", thread: "M18", sensing_range_mm: 8, rated_current_a: 0.2 }),
  part("p-mcb-rogy-c16", "mcb", "Miniature circuit breaker", "ROGY", "JVM16-63 C16", { rated_current_a: 16, curve: "C", poles: 3, breaking_capacity_ka: 10 }),
];

// The wider demo catalogue: standard sizes from the makers' size tables. Load ratings are typical values, for the demo only.
// Bore, outer diameter and width in mm, and the dynamic load in kN.
const SIZE: Record<string, [number, number, number, number]> = {
  "6000": [10, 26, 8, 4.75], "6001": [12, 28, 8, 5.4], "6002": [15, 32, 9, 5.85], "6003": [17, 35, 10, 6.37], "6004": [20, 42, 12, 9.95], "6005": [25, 47, 12, 11.9],
  "6200": [10, 30, 9, 5.4], "6201": [12, 32, 10, 7.28], "6202": [15, 35, 11, 8.06], "6203": [17, 40, 12, 9.95], "6204": [20, 47, 14, 13.5], "6205": [25, 52, 15, 14.8],
  "6206": [30, 62, 16, 20.3], "6207": [35, 72, 17, 27], "6208": [40, 80, 18, 32.5], "6209": [45, 85, 19, 35.1], "6210": [50, 90, 20, 37.1],
  "6300": [10, 35, 11, 8.52], "6301": [12, 37, 12, 9.75], "6302": [15, 42, 13, 11.9], "6303": [17, 47, 14, 14.3], "6304": [20, 52, 15, 16.8], "6305": [25, 62, 17, 23.4], "6306": [30, 72, 19, 29.6],
};
const sized = (id: string, brand: string, size: string, suffix: string, seal: string, load = 1) => {
  const [d, D, w, c] = SIZE[size];
  return bearing(id, brand, size + suffix, d, D, w, seal, Math.round(c * load * 10) / 10);
};
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
const inches = (n: number) => Math.round(n * 25.4);
const mcb = (id: string, pn: string, poles: number, amps: number, curve = "C") =>
  part(id, "mcb", "Miniature circuit breaker", "Schneider", pn, { rated_current_a: amps, curve, poles, breaking_capacity_ka: 10 });
const prox = (id: string, pn: string, thread: string, range: number) =>
  part(id, "proximity_sensor", "Inductive proximity sensor", "Omron", pn, { sensing_type: "Inductive", output: "NPN NO", supply_voltage: "12-24VDC", thread, sensing_range_mm: range });
const seal = (shaft: number, bore: number, width: number) =>
  part(`p-seal-${shaft}-${bore}`, "oil_seal", "Rotary shaft oil seal", "NOK", `TC-${shaft}-${bore}-${width}`, { shaft_dia_mm: shaft, bore_dia_mm: bore, width_mm: width });

const MORE_PARTS: Part[] = [
  ...range(6200, 6210).map((n) => sized(`p-${n}-skf`, "SKF", n, "-2RS", "2RS")),
  ...range(6200, 6210).map((n) => sized(`p-${n}zz-fag`, "FAG", n, "-ZZ", "ZZ")),
  ...range(6200, 6210).map((n) => sized(`p-${n}-ntn`, "NTN", n, "LLU", "2RS", 0.95)),
  ...range(6300, 6306).map((n) => sized(`p-${n}-skf`, "SKF", n, "-2RS", "2RS")),
  ...range(6000, 6005).map((n) => sized(`p-${n}-skf`, "SKF", n, "-2RS", "2RS")),
  ...[36, 38, 40, 44, 46, 48, 50].map((n) => belt(`p-a${n}-fenner`, "Fenner", `A-${n}`, "A", inches(n))),
  ...[44, 46, 48, 50, 54, 56, 60].map((n) => belt(`p-b${n}-fenner`, "Fenner", `B-${n}`, "B", inches(n))),
  ...[50, 54, 56].map((n) => belt(`p-b${n}-pix`, "PIX", `B${n}`, "B", inches(n))),
  ...[60, 75].map((n) => belt(`p-c${n}-fenner`, "Fenner", `C-${n}`, "C", inches(n))),
  ...([[9, "09"], [12, "12"], [18, "18"], [38, "38"]] as const).map(([a, n]) => contactor(`p-lc1d${n}`, "Schneider", `LC1D${n}BD`, a, "24VDC")),
  ...([[9, "09"], [12, "12"], [18, "18"], [32, "32"]] as const).map(([a, n]) => contactor(`p-lc1d${n}m7`, "Schneider", `LC1D${n}M7`, a, "220VAC")),
  ...([[9, 3], [12, 4], [17, 5], [32, 7], [38, 8]] as const).map(([a, n]) => contactor(`p-3rt202${n}`, "Siemens", `3RT202${n}-1BB40`, a, "24VDC")),
  contactor("p-3rt2026-ac", "Siemens", "3RT2026-1AP00", 25, "230VAC"),
  ...([[1, 6], [1, 10], [1, 16], [1, 20], [1, 32], [3, 10], [3, 25], [3, 32], [3, 40]] as const).map(([poles, a]) =>
    mcb(`p-mcb-${poles}p-c${a}`, `A9F74${poles}${String(a).padStart(2, "0")}`, poles, a)),
  mcb("p-mcb-1p-b16", "A9F73116", 1, 16, "B"),
  prox("p-prox-m8", "E2E-X1R5E1", "M8", 1.5), prox("p-prox-m18", "E2E-X10ME1", "M18", 10), prox("p-prox-m30", "E2E-X18ME1", "M30", 18),
  seal(20, 35, 7), seal(25, 40, 7), seal(25, 47, 7), seal(30, 47, 7), seal(30, 52, 7), seal(40, 62, 8), seal(45, 62, 8), seal(50, 72, 8),
];

/** The first one wins when two have the same maker and number, so the original demo parts keep their ids. */
export const PARTS: Part[] = [...BASE_PARTS, ...MORE_PARTS].filter((p, i, all) => all.findIndex((q) => q.brand === p.brand && q.partNumber === p.partNumber) === i);

export interface MockSeller {
  id: string; name: string; type: SellerType; area: string; lat: number; lng: number; phone: string;
  verified: boolean; completedOrders: number; avgResponseMinutes: number | null; categories: Category[];
}
const seller = (n: number, name: string, type: SellerType, area: string, lat: number, lng: number, verified: boolean, completedOrders: number, avgResponseMinutes: number, categories: Category[]): MockSeller =>
  ({ id: `s${n}`, name, type, area, lat, lng, phone: `+91 00000 000${String(n).padStart(2, "0")}`, verified, completedOrders, avgResponseMinutes, categories });

export const SELLERS: MockSeller[] = [
  seller(1, "Sharma Bearings", "dealer", "Hingna Road", 21.115, 78.9852, true, 23, 4, ["ball_bearing", "oil_seal", "v_belt"]),
  seller(2, "Vidarbha Industrial Spares", "dealer", "Hingna MIDC", 21.1262, 79.0085, true, 41, 6, ["ball_bearing", "contactor", "mcb"]),
  seller(3, "Balaji Motor Rewinding", "repair_shop", "Digdoh", 21.0962, 79.0035, true, 12, 9, ["ball_bearing", "contactor", "oil_seal"]),
  seller(4, "Deccan Forge Works", "factory", "Hingna MIDC", 21.1012, 78.974, true, 5, 11, ["ball_bearing", "v_belt", "proximity_sensor"]),
  seller(5, "Nag Agro Equipments", "factory", "Hingna MIDC", 21.0808, 78.9775, false, 2, 18, ["ball_bearing", "contactor", "oil_seal"]),
  seller(6, "Patil Electricals", "dealer", "Wadi", 21.1398, 78.9777, true, 30, 5, ["contactor", "mcb", "proximity_sensor"]),
  seller(7, "Gandhibagh Bearing House", "dealer", "Gandhibagh", 21.153, 79.1, true, 64, 7, ["ball_bearing", "oil_seal"]),
  seller(8, "Butibori Automation", "dealer", "Butibori MIDC", 20.932, 79.004, true, 19, 8, ["contactor", "proximity_sensor", "mcb"]),
  seller(9, "Wadi Belt Centre", "dealer", "Wadi", 21.1475, 79.002, false, 8, 12, ["v_belt", "ball_bearing"]),
  seller(10, "Mihan Tooling Stores", "factory", "MIHAN", 21.052, 79.05, true, 3, 15, ["ball_bearing", "proximity_sensor", "contactor"]),
  seller(11, "Hingna Bearing Point", "dealer", "Hingna MIDC", 21.1188, 78.9969, true, 17, 5, ["ball_bearing", "oil_seal"]),
  seller(12, "Wanadongri Electric Stores", "dealer", "Wanadongri", 21.0955, 78.9786, true, 26, 6, ["contactor", "mcb", "proximity_sensor"]),
  seller(13, "Kalamna Power Transmission", "dealer", "Kalamna", 21.1645, 79.1255, true, 33, 8, ["v_belt", "ball_bearing"]),
  seller(14, "Butibori Bearing Centre", "dealer", "Butibori MIDC", 20.9268, 78.9632, true, 21, 7, ["ball_bearing", "oil_seal", "v_belt"]),
  seller(15, "MIDC Motor Works", "repair_shop", "Hingna MIDC", 21.1036, 79.0011, true, 9, 10, ["contactor", "ball_bearing", "mcb"]),
  seller(16, "Wardha Road Switchgear", "dealer", "Wardha Road", 21.0805, 79.0698, false, 4, 14, ["mcb", "contactor"]),
  seller(17, "Sitabuldi Seal House", "dealer", "Sitabuldi", 21.1436, 79.0822, true, 38, 6, ["oil_seal", "ball_bearing"]),
  seller(18, "Kamptee Road Automation", "dealer", "Kamptee Road", 21.1832, 79.0927, true, 14, 9, ["proximity_sensor", "contactor"]),
  seller(19, "Pratap Engineering Spares", "factory", "Hingna MIDC", 21.1129, 78.9842, true, 6, 13, ["ball_bearing", "v_belt", "contactor"]),
  seller(20, "Itwari Belt and Hardware", "dealer", "Itwari", 21.1515, 79.1068, false, 3, 16, ["v_belt"]),
];

/** The shop signed in on the seller side of the demo. */
export const DEMO_SELLER_ID = "s1";
/** Owner id used for the demo factory's own spares. */
export const DEMO_FACTORY_ID = "f1";

type Row = [owner: string, partId: string, qty: number, price: number | null, condition: Condition, hoursAgo: number, minKeep?: number];
export const INVENTORY: Row[] = [
  ["s1", "p-6205-ntn", 14, 180, "new", 2], ["s1", "p-6205zz-fag", 9, 165, "new", 2], ["s1", "p-6204-skf", 20, 150, "new", 26],
  ["s1", "p-6206-skf", 6, 290, "new", 26], ["s1", "p-seal-35", 18, 95, "new", 70], ["s1", "p-b52-pix", 4, 340, "new", 200],
  ["s1", "p-6304-zkl", 8, 240, "new", 5],
  ["s2", "p-6205-skf", 12, 195, "new", 5], ["s2", "p-lc1d25m7", 3, 1650, "new", 8], ["s2", "p-mcb-c16", 7, 1480, "new", 8], ["s2", "p-mcb-rogy-c16", 6, 780, "new", 8],
  ["s3", "p-6205-skf", 2, 210, "new", 220], ["s3", "p-lc1d32", 1, 1900, "refurbished", 30], ["s3", "p-6304-zkl", 2, 180, "used", 30],
  ["s4", "p-6205-skf", 3, 120, "used", 20, 2], ["s4", "p-b52-fenner", 2, null, "new", 20], ["s4", "p-prox-m12", 1, 900, "used", 20], ["s4", "p-prox-m18-pf", 1, 1400, "used", 20],
  ["s5", "p-6206-skf", 4, 240, "new", 90, 1],
  ["s6", "p-3rt2026", 5, 2350, "new", 3], ["s6", "p-mcb-c16", 10, 1420, "new", 3], ["s6", "p-mcb-rogy-c16", 4, 820, "new", 3], ["s6", "p-prox-m18-pf", 3, 2450, "new", 3],
  ["s7", "p-6205-skf", 60, 175, "new", 4], ["s7", "p-6203-skf", 45, 120, "new", 4], ["s7", "p-6207-fag", 22, 420, "new", 4],
  ["s8", "p-lc1d25", 8, 2100, "new", 12], ["s8", "p-prox-m12", 6, 1650, "new", 12],
  ["s9", "p-b52-fenner", 11, 360, "new", 6], ["s9", "p-b53-fenner", 5, 370, "new", 6], ["s9", "p-a42-fenner", 9, 260, "new", 6],
  ["s10", "p-prox-m12", 2, 1100, "used", 50],
  ["f1", "p-6204-skf", 6, 110, "new", 48, 2], ["f1", "p-lc1d25", 2, null, "used", 48, 2], ["f1", "p-a42-fenner", 3, 200, "new", 120, 1],
  ["s7", "p-6300-skf", 25, 160, "new", 4], ["s7", "p-6301-skf", 20, 170, "new", 4], ["s7", "p-6302-skf", 18, 185, "new", 4], ["s7", "p-6303-skf", 16, 210, "new", 4],
  ["s11", "p-6200-skf", 15, 95, "new", 3], ["s11", "p-6201-skf", 12, 105, "new", 3], ["s11", "p-6202-skf", 18, 115, "new", 3], ["s11", "p-6208-skf", 6, 520, "new", 3],
  ["s11", "p-6209-skf", 4, 610, "new", 3], ["s11", "p-seal-25-40", 20, 60, "new", 3], ["s11", "p-seal-30-47", 14, 70, "new", 3],
  ["s12", "p-lc1d09", 6, 1150, "new", 6], ["s12", "p-lc1d12", 5, 1290, "new", 6], ["s12", "p-lc1d18", 4, 1550, "new", 6], ["s12", "p-mcb-1p-c10", 20, 210, "new", 6],
  ["s12", "p-mcb-1p-c16", 25, 220, "new", 6], ["s12", "p-mcb-1p-c32", 10, 260, "new", 6], ["s12", "p-prox-m18", 3, 1750, "new", 6],
  ["s13", "p-a36-fenner", 10, 180, "new", 10], ["s13", "p-a40-fenner", 12, 200, "new", 10], ["s13", "p-b48-fenner", 8, 300, "new", 10], ["s13", "p-b56-fenner", 6, 380, "new", 10],
  ["s13", "p-c60-fenner", 4, 620, "new", 10], ["s13", "p-6206zz-fag", 10, 250, "new", 10],
  ["s14", "p-6305-skf", 8, 420, "new", 7], ["s14", "p-6306-skf", 6, 560, "new", 7], ["s14", "p-6208zz-fag", 9, 470, "new", 7], ["s14", "p-seal-40-62", 10, 110, "new", 7], ["s14", "p-b50-fenner", 7, 330, "new", 7],
  ["s15", "p-3rt2025", 3, 2050, "new", 15], ["s15", "p-3rt2027", 2, 2900, "refurbished", 15], ["s15", "p-6204-ntn", 6, 140, "used", 15], ["s15", "p-mcb-3p-c25", 4, 1520, "new", 15],
  ["s16", "p-mcb-3p-c32", 6, 1690, "new", 30], ["s16", "p-mcb-3p-c40", 4, 1890, "new", 30], ["s16", "p-mcb-1p-c20", 15, 230, "new", 30], ["s16", "p-lc1d38", 2, 3100, "new", 30],
  ["s17", "p-seal-20-35", 30, 45, "new", 5], ["s17", "p-seal-45-62", 8, 130, "new", 5], ["s17", "p-seal-50-72", 6, 150, "new", 5], ["s17", "p-6003-skf", 20, 85, "new", 5], ["s17", "p-6004-skf", 18, 95, "new", 5],
  ["s18", "p-prox-m8", 5, 1600, "new", 9], ["s18", "p-prox-m30", 2, 2600, "new", 9], ["s18", "p-3rt2024", 4, 1800, "new", 9], ["s18", "p-3rt2028", 2, 3300, "new", 9],
  ["s19", "p-6210-skf", 2, 690, "used", 40, 1], ["s19", "p-b60-fenner", 2, null, "new", 40], ["s19", "p-lc1d32m7", 1, 1700, "used", 40],
  ["s20", "p-a44-fenner", 10, 210, "new", 20], ["s20", "p-a46-fenner", 8, 215, "new", 20], ["s20", "p-a48-fenner", 9, 225, "new", 20], ["s20", "p-b50-pix", 6, 310, "new", 20],
  ["s20", "p-b54-pix", 5, 330, "new", 20], ["s20", "p-b56-pix", 4, 345, "new", 20],
];

export const MACHINES = [
  { id: "m1", name: "Injection moulding machine 2", model: "Windsor Sprint 180T", location: "Bay A, line 1", partIds: ["p-6205-skf", "p-b52-fenner", "p-lc1d25", "p-prox-m12", "p-seal-35"] },
  { id: "m2", name: "Granulator", model: "Scrap grinder 15 HP", location: "Bay C", partIds: ["p-6206-skf", "p-b52-fenner", "p-mcb-c16"] },
  { id: "m3", name: "Cooling tower pump", model: "Kirloskar 7.5 HP", location: "Utility yard", partIds: ["p-6204-skf", "p-seal-35", "p-lc1d25"] },
  { id: "m4", name: "Air compressor", model: "15 HP screw compressor", location: "Compressor room", partIds: ["p-6306-skf", "p-b50-fenner", "p-lc1d32", "p-mcb-3p-c32"] },
  { id: "m5", name: "Blow moulding machine", model: "5 litre, single station", location: "Bay B", partIds: ["p-6204-skf", "p-a42-fenner", "p-3rt2026", "p-prox-m18", "p-seal-30-47"] },
  { id: "m6", name: "Conveyor line 3", model: "Belt conveyor 12 m", location: "Packing hall", partIds: ["p-6206-skf", "p-b52-fenner", "p-mcb-1p-c16", "p-prox-m8"] },
];

/** Four more demo factories elsewhere in Nagpur, with a month of requests, so the shortage map has something to show. */
export const REGION_FACTORIES = [
  { n: 3, name: "Butibori Steel Tubes (demo)", area: "Butibori MIDC", lat: 20.931, lng: 78.968 },
  { n: 4, name: "Kalamna Food Packers (demo)", area: "Kalamna", lat: 21.166, lng: 79.121 },
  { n: 5, name: "Wadi Textiles (demo)", area: "Wadi", lat: 21.142, lng: 78.995 },
  { n: 6, name: "MIHAN Auto Components (demo)", area: "MIHAN", lat: 21.058, lng: 79.041 },
];
/** [factory in the list above, part, days ago]. No part = a part that is not in the catalogue. */
export const REGION_HISTORY: [number, string | null, number][] = [
  [0, "p-6305-skf", 2], [0, "p-6306-skf", 5], [0, "p-6205-skf", 8], [0, "p-seal-40-62", 12], [0, "p-6208zz-fag", 15], [0, "p-6305-skf", 21], [0, "p-b50-fenner", 26],
  [1, "p-b52-fenner", 1], [1, "p-a42-fenner", 4], [1, "p-b56-fenner", 9], [1, "p-b52-fenner", 17], [1, "p-6206zz-fag", 23],
  [2, "p-lc1d25", 3], [2, "p-mcb-1p-c16", 6], [2, "p-lc1d18", 11], [2, "p-3rt2026", 19], [2, null, 24],
  [3, "p-prox-m18", 2], [3, "p-prox-m12", 7], [3, "p-prox-m8", 13], [3, "p-lc1d32", 18],
];

export const FACTORY: Factory = {
  name: "Orange City Plastics", area: "Hingna MIDC", address: "Plot 00 (demo), Hingna MIDC, Nagpur", contactName: "Maintenance desk",
  phone: "+91 00000 00000", lat: 21.1075, lng: 78.992, downtimeCostPerHour: 5000, typicalWaitHours: 24,
};

const demo = SELLERS[0];
export const SELLER_PROFILE: SellerProfile = {
  name: demo.name, type: demo.type, area: demo.area, address: "Shop 00 (demo), Hingna Road, Nagpur", phone: demo.phone,
  lat: demo.lat, lng: demo.lng, verified: true, telegramConnected: false,
};

/** A deliberately messy stock sheet, as in AI_ML.md section 7b. */
/** What the demo "reads" from any photo of a stock register page. Only the real AI can look at the photo. */
export const REGISTER_LINES: { text: string; qty: number | null; price: number | null; condition: Condition | null }[] = [
  { text: "SKF 6205 2RS", qty: 8, price: 175, condition: null },
  { text: "Bearing 6204 ZZ FAG", qty: 5, price: 120, condition: null },
  { text: "Fenner B-52 belt", qty: 3, price: 340, condition: null },
  { text: "LC1D25 BD contactor", qty: 2, price: 2050, condition: "used" },
  { text: "Oil seal 35x52x7", qty: 12, price: 90, condition: null },
  { text: "Coupling spider L-095", qty: 4, price: null, condition: null },
];

export const MESSY_CSV = `Maal ka naam,Make,Sankhya,Rate (Rs),Haalat,Remarks
Bearing 62O5 2RS,SKF,baara,Rs. 180/-,naya,rack 2
brg 6206-2rs,skf,4 nos,290,New,
V belt B 52,,6,345/-,,old stock
Contactor LC1D25 24V,Schneider,2 pcs,"2,100",used,tested ok
Oil seal 35x52x7,NOK,,95,new,qty not counted
Motor coupling L-095 spider,,5,220,new,
Prox sensor E2E-X5ME1,Omron,1,900,purana,from line 3
`;
