import { safeNext } from "@/lib/session";
import { Welcome } from "./welcome";

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ as?: string; next?: string }> }) {
  const { as, next } = await searchParams;
  return <Welcome key={as} side={as === "factory" || as === "seller" ? as : null} next={safeNext(next)} />;
}
