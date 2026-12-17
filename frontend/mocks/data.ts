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

export const PARTS: Part[] = [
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
];

export const MACHINES = [
  { id: "m1", name: "Injection moulding machine 2", model: "Windsor Sprint 180T", location: "Bay A, line 1", partIds: ["p-6205-skf", "p-b52-fenner", "p-lc1d25", "p-prox-m12", "p-seal-35"] },
  { id: "m2", name: "Granulator", model: "Scrap grinder 15 HP", location: "Bay C", partIds: ["p-6206-skf", "p-b52-fenner", "p-mcb-c16"] },
  { id: "m3", name: "Cooling tower pump", model: "Kirloskar 7.5 HP", location: "Utility yard", partIds: ["p-6204-skf", "p-seal-35", "p-lc1d25"] },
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
export const MESSY_CSV = `Maal ka naam,Make,Sankhya,Rate (Rs),Haalat,Remarks
Bearing 62O5 2RS,SKF,baara,Rs. 180/-,naya,rack 2
brg 6206-2rs,skf,4 nos,290,New,
V belt B 52,,6,345/-,,old stock
Contactor LC1D25 24V,Schneider,2 pcs,"2,100",used,tested ok
Oil seal 35x52x7,NOK,,95,new,qty not counted
Motor coupling L-095 spider,,5,220,new,
Prox sensor E2E-X5ME1,Omron,1,900,purana,from line 3
`;
