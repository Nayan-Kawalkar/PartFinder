import { safeNext } from "@/lib/session";
import { Login } from "./login";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return <Login next={safeNext(next)} error={error ?? null} />;
}
