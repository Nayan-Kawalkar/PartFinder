import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import type { Session } from "@/lib/types";
import { HttpError } from "./http";
import { auth, db, ok } from "./supabase";

export interface User extends Session { id: string; admin: boolean }

/** Platform admins: the emails in ADMIN_EMAILS, separated by commas. Google checks that people own their email address. */
const isAdmin = (email: string | null) => !!email && (process.env.ADMIN_EMAILS ?? "").split(",").some((a) => a.trim().toLowerCase() === email.toLowerCase());

/** Null when nobody is signed in. Renews the login by itself while the person keeps using the app. */
export async function currentUser(): Promise<User | null> {
  const { data, error } = await (await auth()).getClaims();
  // No internet between us and Supabase is not the same as signed out: do not send the person to the login page for it.
  if (error && isAuthRetryableFetchError(error)) throw new HttpError(503, "LOGIN_BUSY", "The login service did not answer");
  if (!data) return null;
  const { sub: id, email = null, user_metadata } = data.claims;
  const profile = ok(await db().from("profiles").select("factory_id, seller_id").eq("id", id).maybeSingle());
  return { id, email, name: user_metadata?.full_name || email || "PartFinder user", factoryId: profile?.factory_id ?? null, sellerId: profile?.seller_id ?? null, admin: isAdmin(email) };
}

export async function signedIn(): Promise<User> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "SIGNED_OUT", "Sign in first");
  return user;
}

const missing = (what: string) => new HttpError(403, "WRONG_SIDE", `This login has no ${what}`);

export async function engineer() {
  const user = await signedIn();
  if (!user.factoryId) throw missing("factory");
  return { ...user, factoryId: user.factoryId };
}

export async function admin() {
  const user = await signedIn();
  if (!user.admin) throw new HttpError(403, "NOT_ADMIN", "This login is not an admin");
  return user;
}

export async function seller() {
  const user = await signedIn();
  if (!user.sellerId) throw missing("shop");
  return { ...user, sellerId: user.sellerId };
}
