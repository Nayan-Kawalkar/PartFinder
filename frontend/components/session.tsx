"use client";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeftRight, LogOut, Plus, ShieldCheck } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { api } from "@/lib/api";
import { setBreakdown } from "@/lib/breakdown";
import { useSession } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { hasSide, homeFor, withNext, type Side } from "@/lib/session";
import { Bearing } from "./bearing";
import { Button, LinkButton, LoadError, toast } from "./ui";

export function Splash({ error, retry }: { error: boolean; retry: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      {error ? <LoadError retry={retry} /> : <div role="status" aria-label={t("ui.loading")}><Bearing running className="size-20" /></div>}
    </main>
  );
}

/**
 * Shows its pages only to someone who has this side, and sends everyone else to the right place.
 * This is for convenience, not security: the API and Row Level Security must refuse the data as well.
 */
export function SignedIn({ side, children }: { side: Side; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data: session, isError, refetch } = useSession();
  const allowed = !!session && hasSide(session, side);
  useEffect(() => {
    if (session === undefined || allowed) return;
    const home = homeFor(session);
    router.replace(home === "/login" || home === "/welcome" ? withNext(home, path + window.location.search) : home);
  }, [session, allowed, path, router]);
  return allowed ? children : <Splash error={isError && session === undefined} retry={() => void refetch()} />;
}

export const useSignOut = () =>
  useMutation({
    mutationFn: api.signOut,
    onSuccess: () => {
      setBreakdown(null);
      // A full reload on purpose, so nothing of this person's stays in memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    },
    onError: () => toast(t("ui.error"), "stop"),
  });

/** One login can hold a factory and a shop, so this is also where the other side is opened or added. */
export function Account({ side }: { side: Side }) {
  const { data: session } = useSession();
  const signOut = useSignOut();
  if (!session) return null;
  const other: Side = side === "factory" ? "seller" : "factory";
  const has = hasSide(session, other);
  return (
    <section aria-labelledby="account" className="flex flex-col gap-4 border-t border-line pt-6">
      <h2 id="account" className="display text-2xl">{t("account.title")}</h2>
      <p><span className="block font-semibold">{session.name}</span>{session.email && <span className="block break-words text-muted">{session.email}</span>}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <LinkButton variant="outline" href={has ? (other === "seller" ? "/dashboard" : "/") : `/welcome?as=${other}`}>
          {has ? <ArrowLeftRight className="size-5" aria-hidden /> : <Plus className="size-5" aria-hidden />}{t(`account.${has ? "open" : "add"}.${other}`)}
        </LinkButton>
        {session.admin && <LinkButton variant="outline" href="/admin"><ShieldCheck className="size-5" aria-hidden />{t("admin.open")}</LinkButton>}
        <Button variant="outline" busy={signOut.isPending} onClick={() => signOut.mutate()}><LogOut className="size-5" aria-hidden />{t("account.signOut")}</Button>
      </div>
    </section>
  );
}
