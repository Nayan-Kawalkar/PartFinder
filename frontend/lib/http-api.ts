import { ApiError } from "./api-error";
import { SignedOutError } from "./session";
import type { Api, Session } from "./types";

// Paths from BACKEND.md section 5 where they exist. The ones marked (+) still need agreeing with Member B.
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
  // Check `next` there too (see safeNext): it arrives from the address bar.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- an API route that leaves for Google
  async signInWithGoogle(next) { window.location.assign(`/api/auth/google?next=${encodeURIComponent(next)}`); },
  createProfile: (input) => call("/profile", "POST", input), // (+) the server sets the role, and must refuse "admin"
  signOut: () => call("/auth/signout", "POST"), // (+)
  async identify({ photoUrl }) {
    const form = new FormData();
    if (photoUrl) form.set("image", await (await fetch(photoUrl)).blob(), "part.jpg");
    return call("/identify", "POST", form);
  },
  getIdentify: (id) => call(`/identify/${id}`), // (+)
  autocomplete: (q) => call(`/search?q=${encodeURIComponent(q)}`),
  async search({ partId, radiusM }) {
    const f = await httpApi.getFactory();
    return call(`/search?partId=${partId}&lat=${f.lat}&lng=${f.lng}&radius=${radiusM}&substitutes=true`);
  },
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
};
