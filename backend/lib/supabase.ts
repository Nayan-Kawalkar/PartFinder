import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { badInput, HttpError, notFound } from "./http";

function setting(name: string) {
  const value = process.env[name];
  if (!value) throw new HttpError(503, "DATABASE_NOT_SET_UP", `${name} is missing in backend/.env.local`);
  return value;
}
const url = () => setting("NEXT_PUBLIC_SUPABASE_URL");

let client: SupabaseClient | undefined;
/** The database, with full access. It sees everything, so every query must say whose rows it wants. */
export const db = () => (client ??= createClient(url(), setting("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } }));

/** Login only. The session lives in cookies that page scripts cannot read. Make a new one for every request. */
export async function auth() {
  const jar = await cookies();
  const client = createServerClient(url(), setting("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" },
    cookies: { getAll: () => jar.getAll(), setAll: (list) => list.forEach((c) => jar.set(c.name, c.value, c.options)) },
  });
  return client.auth;
}

interface DbError { code?: string; message: string }

interface Answer { data: unknown; error: DbError | null }
/** The data of a successful answer: leaves out the failed half of supabase-js's types. */
type DataOf<A> = A extends { error: DbError } ? never : A extends { data: infer T } ? T : never;

/** Unwraps a database answer, or throws. Use it on every query: supabase-js returns errors instead of throwing them. */
export function ok<A extends Answer>({ data, error }: A): DataOf<A> {
  if (!error) return data as DataOf<A>;
  if (error.code === "22P02") throw notFound(); // an id in the address that is not a real id
  if (error.code === "23503" || error.code === "23514") throw badInput("This does not match anything in the database");
  if (error.code === "PGRST205" || error.code === "PGRST202") throw new HttpError(503, "DATABASE_NOT_SET_UP", "Run the files in supabase/migrations first");
  throw new Error(error.message, { cause: error });
}

/** Like `ok`, for one row that has to exist. */
export function found<A extends Answer>(answer: A, what?: string): NonNullable<DataOf<A>> {
  const row = ok(answer);
  if (!row) throw notFound(what);
  return row;
}
