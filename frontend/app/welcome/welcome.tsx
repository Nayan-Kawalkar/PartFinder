"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Factory, LogOut, Store } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Bearing } from "@/components/bearing";
import { FactoryForm, ShopForm } from "@/components/profile-forms";
import { Splash, useSignOut } from "@/components/session";
import { Page } from "@/components/shell";
import { Button, toast } from "@/components/ui";
import { api, USE_MOCKS } from "@/lib/api";
import { useSession } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { hasSide, homeFor, withNext, type Side } from "@/lib/session";

const SIDES = [{ side: "factory", icon: Factory }, { side: "seller", icon: Store }] as const;

export function Welcome({ side, next }: { side: Side | null; next: string | null }) {
  const router = useRouter();
  const client = useQueryClient();
  const { data: session, isError, refetch } = useSession();
  const signOut = useSignOut();
  const create = useMutation({ mutationFn: api.createProfile, onSuccess: () => client.invalidateQueries(), onError: () => toast(t("ui.error"), "stop") });

  const done = !!session && (side ? hasSide(session, side) : homeFor(session) !== "/welcome");
  const to = session === null ? withNext("/login", next) : done ? (next ?? (side === "seller" ? "/dashboard" : homeFor(session))) : null;
  useEffect(() => { if (to) router.replace(to); }, [to, router]);
  if (!session || done) return <Splash error={isError && session === undefined} retry={() => void refetch()} />;

  const form = { submit: t("welcome.finish"), busy: create.isPending };
  return (
    <>
      <header className="on-panel flex items-center justify-between gap-3 bg-panel px-4 py-2 text-white lg:px-8">
        <p className="display flex items-center gap-2.5 text-2xl"><Bearing running={false} className="size-9" />PartFinder</p>
        <Button variant="panel" busy={signOut.isPending} onClick={() => signOut.mutate()}><LogOut className="size-5" aria-hidden />{t("account.signOut")}</Button>
      </header>
      <main>
        {side ? (
          <Page center back title={t(`welcome.${side}.title`)} intro={t(`welcome.${side}.intro`)}>
            {side === "factory"
              ? <FactoryForm {...form} contactName={session.name} onSave={(factory) => create.mutate({ role: "engineer", factory })} />
              : <ShopForm {...form} onSave={(seller) => create.mutate({ role: "seller", seller })} />}
          </Page>
        ) : (
          <Page center title={t("welcome.title")} intro={t("welcome.intro", { who: session.email ?? session.name })}>
            <ul className="grid gap-3 sm:grid-cols-2">
              {SIDES.map(({ side: s, icon: Icon }) => (
                <li key={s}>
                  <Link href={withNext(`/welcome?as=${s}`, next)} className="flex h-full items-center gap-4 rounded-card bg-surface p-5 transition-colors hover:bg-brand-soft sm:flex-col sm:items-start sm:p-6">
                    <Icon className="size-10 shrink-0 text-brand" strokeWidth={1.5} aria-hidden />
                    <span className="min-w-0 flex-1"><span className="display block text-3xl">{t(`welcome.${s}.name`)}</span><span className="mt-1 block text-muted">{t(`welcome.${s}.hint`)}</span></span>
                    <ArrowRight className="shrink-0 text-brand" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-muted">{t("welcome.later")} {USE_MOCKS && t("welcome.mock")}</p>
          </Page>
        )}
      </main>
    </>
  );
}
