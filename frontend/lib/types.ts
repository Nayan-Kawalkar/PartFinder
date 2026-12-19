// SHARED with Member B: agree before changing. Mirrors BACKEND.md section 5.
// Fields marked (+) are needed by the UI but are not in the BACKEND.md API contract yet.

export type Category = "ball_bearing" | "v_belt" | "contactor" | "mcb" | "proximity_sensor" | "oil_seal";
export type SellerType = "dealer" | "repair_shop" | "factory";
export type Condition = "new" | "used" | "refurbished";
export type Fulfilment = "deliver" | "pickup";
export type Specs = Record<string, string | number>;

export interface Part {
  id: string;
  name: string;
  category: Category;
  brand: string;
  partNumber: string;
  specs: Specs;
  imageUrl?: string | null; // (+) parts.image_url. Without it the UI draws the part from its specs
}

export interface SellerStock {
  sellerId: string;
  name: string;
  type: SellerType;
  verified: boolean; // (+)
  completedOrders: number; // (+)
  avgResponseMinutes: number | null; // (+) null until the seller has answered a request
  area: string; // (+)
  distanceM: number;
  qty: number;
  price: number | null; // null = call / lend / swap
  condition: Condition; // (+)
  lat: number;
  lng: number;
  phone: string;
  updatedAt: string;
  callOnly?: boolean; // (+) a factory's own spares: phone them, they cannot receive an alert
  rating?: number | null; // (+) average stars from factories (J3), null until rated
}

export interface Substitute {
  part: Part;
  matchReasons: string[];
  warnings: string[];
  sellers: SellerStock[];
}

export interface SearchResult {
  part: Part;
  exact: SellerStock[];
  substitutes: Substitute[];
  askNearbyCount: number; // (+) same-category sellers who have not listed the part
}

export interface Candidate extends Omit<Part, "id"> {
  partId: string | null;
  confidence: number;
}

/** Ready-made scans for the demo. */
export type SampleId = "bearing" | "belt" | "contactor" | "blurry";

export type ImageQuality = "good" | "blurry" | "too_dark" | "part_not_visible";

export interface IdentifyResult {
  identifyId: string;
  best: Candidate;
  alternatives: Candidate[];
  photoUrl: string | null; // (+) signed URL for photoPath
  source: "gemini" | "cache" | "ocr_fallback";
  imageQuality: ImageQuality; // (+)
}

export type RequestStatus = "open" | "accepted" | "delivered" | "expired" | "cancelled";
export type ResponseStatus = "notified" | "viewed" | "accepted" | "declined" | "too_late";
/** "listed" sellers have the part in stock. "ask" sellers are asked "Do you have this?" (J1). */
export type AlertKind = "listed" | "ask";

export interface SellerResponse {
  sellerId: string;
  name: string;
  type: SellerType;
  area: string;
  phone: string;
  lat: number;
  lng: number;
  distanceM: number;
  kind: AlertKind;
  status: ResponseStatus;
  offeredPart: Part | null;
  condition: Condition | null;
  price: number | null;
  etaMinutes: number | null;
  fulfilment: Fulfilment | null;
  updatedAt: string;
  wave?: number; // (+) 2 = alerted in the second wave, 10 minutes later (BR-16)
}

/** What the factory said about the delivery (J3). */
export interface RequestRating {
  stars: number;
  wrongPart: boolean;
}

export interface PartRequest {
  id: string;
  part: Part | null;
  description: string | null; // (+) used for unknown parts
  photoUrl: string | null;
  machineId: string | null; // (+)
  machineName: string | null; // (+)
  allowSubstitutes: boolean;
  radiusM: number;
  status: RequestStatus;
  acceptedSellerId: string | null;
  breakdownStartedAt: string;
  createdAt: string;
  acceptedAt: string | null;
  resolvedAt: string | null;
  responses: SellerResponse[];
  rating?: RequestRating | null; // (+)
}

export interface CreateRequestInput {
  partId: string | null;
  description?: string;
  photoUrl?: string | null;
  machineId?: string | null;
  allowSubstitutes: boolean;
  radiusM: number;
  breakdownStartedAt: string;
}

/** What a seller sees. `delivery` stays null until they win (BR-12). */
export interface IncomingRequest {
  id: string;
  kind: AlertKind;
  part: Part | null;
  offeredPart: Part | null;
  description: string | null;
  photoUrl: string | null; // (+) the engineer's photo, for parts that are not in the catalog
  area: string;
  distanceM: number;
  breakdownStartedAt: string;
  createdAt: string;
  state: "new" | "won" | "delivered" | "declined" | "taken" | "closed";
  price: number | null;
  etaMinutes: number | null;
  fulfilment: Fulfilment | null;
  delivery: { factoryName: string; address: string; contactName: string; phone: string; lat: number; lng: number } | null;
}

export interface AcceptInput {
  price: number;
  etaMinutes: number;
  fulfilment: Fulfilment;
  addToStock: boolean;
}

export interface Machine {
  id: string;
  name: string;
  model: string;
  location: string;
  parts: Part[];
}

/** Adding or changing a machine (F1). The parts keep this order. */
export interface MachineInput {
  name: string;
  model: string;
  location: string;
  partIds: string[];
}

/** "seller" = the shop's stock. "factory" = the factory's own spares (Epic H). */
export type StockScope = "seller" | "factory";

export interface StockInput {
  qty: number;
  price: number | null;
  condition: Condition;
  minKeep: number;
  availableToOthers: boolean;
}

export interface InventoryItem extends StockInput {
  id: string;
  part: Part | null;
  freeText: string | null; // kept when the row did not match the catalog (BR-18)
  updatedAt: string;
}

export type ImportField = "name" | "partNumber" | "brand" | "qty" | "price" | "condition" | "ignore";
export type MatchStatus = "matched" | "check" | "unknown";

export interface ImportRow {
  raw: string;
  part: Part | null;
  status: MatchStatus;
  qty: number | null;
  price: number | null;
  condition: Condition;
}

export interface ImportPreview {
  headers: string[];
  samples: string[]; // first value in each column, shown next to the mapping
  mapping: ImportField[]; // one per header
  rows: ImportRow[];
  source?: "sheet" | "photo"; // (+) a photo of a stock register has no columns (I2)
  aiColumns?: boolean; // (+) the AI suggested the column mapping
}

export interface Factory {
  name: string;
  area: string;
  address: string; // (+)
  contactName: string; // (+)
  phone: string; // (+)
  lat: number;
  lng: number;
  downtimeCostPerHour: number;
  typicalWaitHours: number; // (+) BR-9
}

export interface SellerProfile {
  name: string;
  type: SellerType;
  area: string;
  address: string; // (+)
  phone: string;
  lat: number;
  lng: number;
  verified: boolean;
  telegramConnected: boolean;
}

/**
 * Who is signed in (+). Mirrors `profiles`: one login can hold a factory, a shop, or both.
 * With neither, the person is new and goes to /welcome.
 */
export interface Session {
  name: string;
  email: string | null;
  factoryId: string | null;
  sellerId: string | null;
  admin?: boolean; // (+) may verify shops and see the totals (ADMIN_EMAILS in backend/.env.local)
}

export type NewProfile =
  | { role: "engineer"; factory: Factory }
  | { role: "seller"; seller: Omit<SellerProfile, "verified" | "telegramConnected"> };

/** The factory's own numbers for the last `days` days (G2). */
export interface FactoryStats {
  days: number;
  requests: number;
  delivered: number;
  expired: number;
  avgAcceptMinutes: number | null;
  avgDowntimeMinutes: number | null;
  savedInr: number;
}

/** Requests from one industrial area, for the shortage map (G1). */
export interface ShortageArea {
  area: string;
  lat: number;
  lng: number;
  requests: number;
  categories: { category: Category | "other"; requests: number }[];
}

export interface AdminShop {
  id: string;
  name: string;
  type: SellerType;
  area: string;
  phone: string;
  verified: boolean;
  hidden: boolean;
  wrongPartFlags: number;
  rating: number | null;
  ratingCount: number;
  completedOrders: number;
  createdAt: string;
}

/** Totals for the pitch, last 30 days (APP_SPEC section 11). */
export interface AdminStats {
  factories: number;
  shops: number;
  unverifiedShops: number;
  hiddenShops: number;
  requests: number;
  delivered: number;
  avgAcceptMinutes: number | null;
  events: { name: string; count: number }[];
}

export interface Api {
  /** Null when nobody is signed in. */
  getSession(): Promise<Session | null>;
  /** `next` is the page to open afterwards. The real one leaves the app for Google and comes back. */
  signInWithGoogle(next: string): Promise<void>;
  /** The shared account for judges, with a factory and a shop. */
  signInDemo(): Promise<void>;
  /** First-time setup. Also used to add the second side to a login. */
  createProfile(input: NewProfile): Promise<void>;
  signOut(): Promise<void>;
  identify(input: { photoUrl: string | null; sample?: SampleId }): Promise<IdentifyResult>;
  getIdentify(id: string): Promise<IdentifyResult>;
  autocomplete(q: string): Promise<Part[]>;
  search(input: { partId: string; radiusM: number }): Promise<SearchResult>;
  listRequests(): Promise<PartRequest[]>;
  getRequest(id: string): Promise<PartRequest>;
  createRequest(input: CreateRequestInput): Promise<{ requestId: string; notifiedSellers: number; existing?: boolean }>;
  cancelRequest(id: string): Promise<void>;
  markReceived(id: string): Promise<void>;
  listMachines(): Promise<Machine[]>;
  getMachine(id: string): Promise<Machine>;
  getFactory(): Promise<Factory>;
  saveFactory(f: Factory): Promise<void>;
  listIncoming(): Promise<IncomingRequest[]>;
  /** Resolves false when another seller was first or the request is closed. */
  acceptRequest(id: string, input: AcceptInput): Promise<boolean>;
  declineRequest(id: string): Promise<void>;
  listInventory(scope: StockScope): Promise<InventoryItem[]>;
  addInventory(scope: StockScope, partId: string, input: StockInput): Promise<void>;
  updateInventory(id: string, input: StockInput): Promise<void>;
  deleteInventory(id: string): Promise<void>;
  previewImport(file: File, scope: StockScope, mapping?: ImportField[]): Promise<ImportPreview>;
  commitImport(scope: StockScope, rows: ImportRow[]): Promise<void>;
  getSeller(): Promise<SellerProfile>;
  saveSeller(s: SellerProfile): Promise<void>;
  connectTelegram(): Promise<{ url: string | null }>; // (+) a one-time link to the bot (A4). Null in the demo, which connects at once
  disconnectTelegram(): Promise<void>; // (+)
  createMachine(input: MachineInput): Promise<{ id: string }>;
  updateMachine(id: string, input: MachineInput): Promise<void>;
  deleteMachine(id: string): Promise<void>;
  /** Once per delivered request. */
  rateRequest(id: string, rating: RequestRating): Promise<void>;
  /** Every request of this factory as a CSV file (J4). */
  exportRequests(): Promise<Blob>;
  /** A photo of a stock register page, read into the same review table as a sheet (I2). */
  previewImportPhoto(photo: File, scope: StockScope): Promise<ImportPreview>;
  getStats(): Promise<FactoryStats>;
  getShortageMap(input: { days: number; category: Category | null }): Promise<ShortageArea[]>;
  adminListShops(): Promise<AdminShop[]>;
  adminUpdateShop(id: string, change: { verified?: boolean; hidden?: boolean }): Promise<void>;
  adminStats(): Promise<AdminStats>;
}
