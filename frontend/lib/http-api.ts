import { ApiError } from "./api-error";
import { SignedOutError } from "./session";
import type { Api, Session } from "./types";

// The routes are in backend/app/api. The ones marked (+) are not in BACKEND.md section 5.
async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    method,
    headers: body && !form ? { "Content-Type": "application/json" } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) throw new SignedOutError();
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(data?.error?.code ?? null, data?.error?.message ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const httpApi: Api = {
  getSession: () => call<Session>("/me").catch((e) => { if (e instanceof SignedOutError) return null; throw e; }), // (+)
  // (+) GET starts Supabase signInWithOAuth on the server. The callback redirects to `next`, or to /login?error=1 if it fails.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- an API route that leaves for Google
  async signInWithGoogle(next) { window.location.assign(`/api/auth/google?next=${encodeURIComponent(next)}`); },
  signInDemo: () => call("/auth/demo", "POST"), // (+)
  createProfile: (input) => call("/profile", "POST", input), // (+)
  signOut: () => call("/auth/signout", "POST"), // (+)
  async identify({ photoUrl }) {
    const form = new FormData();
    if (photoUrl) form.set("image", await (await fetch(photoUrl)).blob(), "part.jpg");
    return call("/identify", "POST", form);
  },
  getIdentify: (id) => call(`/identify/${id}`), // (+)
  autocomplete: (q) => call(`/search?q=${encodeURIComponent(q)}`),
  search: ({ partId, radiusM }) => call(`/search?partId=${encodeURIComponent(partId)}&radius=${radiusM}`), // the server knows where the factory is
  listRequests: () => call("/request"), // (+)
  getRequest: (id) => call(`/request/${id}`), // (+)
  createRequest: (input) => call("/request", "POST", input),
  cancelRequest: (id) => call(`/request/${id}/cancel`, "POST"), // (+)
  markReceived: (id) => call(`/request/${id}/received`, "POST"),
  listMachines: () => call("/machines"), // (+)
  getMachine: (id) => call(`/machines/${id}`),
  getFactory: () => call("/factory"), // (+)
  saveFactory: (f) => call("/factory", "PATCH", f), // (+)
  listIncoming: () => call("/seller/requests"), // (+)
  acceptRequest: async (id, input) => (await call<{ won: boolean }>(`/request/${id}/accept`, "POST", input)).won, // (+)
  declineRequest: (id) => call(`/request/${id}/decline`, "POST"), // (+)
  listInventory: (scope) => call(`/inventory?scope=${scope}`),
  addInventory: (scope, partId, input) => call("/inventory", "POST", { scope, partId, ...input }),
  updateInventory: (id, input) => call(`/inventory?id=${id}`, "PATCH", input),
  deleteInventory: (id) => call(`/inventory?id=${id}`, "DELETE"),
  previewImport(file, scope, mapping) {
    const form = new FormData();
    form.set("file", file);
    form.set("scope", scope);
    if (mapping) form.set("mapping", JSON.stringify(mapping));
    return call("/inventory/import/preview", "POST", form);
  },
  commitImport: (scope, rows) => call("/inventory/import/commit", "POST", { scope, rows }),
  getSeller: () => call("/seller"), // (+)
  saveSeller: (s) => call("/seller", "PATCH", s), // (+)
  connectTelegram: () => call("/seller/telegram", "POST"), // (+)
  disconnectTelegram: () => call("/seller/telegram", "DELETE"), // (+)
  createMachine: (input) => call("/machines", "POST", input), // (+)
  updateMachine: (id, input) => call(`/machines/${id}`, "PATCH", input), // (+)
  deleteMachine: (id) => call(`/machines/${id}`, "DELETE"), // (+)
  rateRequest: (id, rating) => call(`/request/${id}/rate`, "POST", rating), // (+)
  async exportRequests() { // (+)
    const res = await fetch("/api/request/export");
    if (res.status === 401) throw new SignedOutError();
    if (!res.ok) throw new ApiError(null, `Request failed (${res.status})`);
    return res.blob();
  },
  previewImportPhoto(photo, scope) { // (+)
    const form = new FormData();
    form.set("image", photo);
    form.set("scope", scope);
    return call("/inventory/import/photo", "POST", form);
  },
  getStats: () => call("/stats"), // (+)
  getShortageMap: ({ days, category }) => call(`/stats/shortage?days=${days}${category ? `&category=${category}` : ""}`), // (+)
  adminListShops: () => call("/admin/shops"), // (+)
  adminUpdateShop: (id, change) => call(`/admin/shops?id=${id}`, "PATCH", change), // (+)
  adminStats: () => call("/admin/stats"), // (+)
};
