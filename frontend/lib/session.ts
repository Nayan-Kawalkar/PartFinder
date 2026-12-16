import type { Session } from "./types";

export type Side = "factory" | "seller";

/** The API answered 401. Providers turns this into "nobody is signed in". */
export class SignedOutError extends Error {}

export const hasSide = (s: Session, side: Side) => (side === "factory" ? s.factoryId : s.sellerId) !== null;

export function homeFor(s: Session | null): string {
  if (!s) return "/login";
  return hasSide(s, "factory") ? "/" : hasSide(s, "seller") ? "/dashboard" : "/welcome";
}

/** Only a plain path in this app may follow sign-in, so a link cannot send people to another site. */
export const safeNext = (next: unknown): string | null => (typeof next === "string" && /^\/(?!.*\/\/)(\w[\w\-/%?=&]*)?$/.test(next) ? next : null);

export const withNext = (path: string, next: string | null) => (next && next !== "/" ? `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}` : path);
