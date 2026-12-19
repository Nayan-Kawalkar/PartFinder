"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Eye, EyeOff, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Splash } from "@/components/session";
import { Page } from "@/components/shell";
import { Button, LinkButton, LoadError, Skeleton, Tag, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { day } from "@/lib/format";
import { useSession } from "@/lib/hooks";
import { t, type MessageKey } from "@/lib/i18n";
import { withNext } from "@/lib/session";
import type { AdminShop } from "@/lib/types";

function Totals() {
  const { data: s, isError, refetch } = useQuery({ queryKey: ["admin-stats"], queryFn: api.adminStats });
  if (isError) return <LoadError retry={() => void refetch()} />;
  if (!s) return <Skeleton className="h-40" />;
  const stats: [MessageKey, number | string][] = [
    ["admin.factories", s.factories], ["admin.shops", s.shops], ["admin.unverified", s.unverifiedShops], ["admin.hidden", s.hiddenShops],
    ["admin.requests", s.requests], ["insights.delivered", s.delivered], ["insights.firstAccept", s.avgAcceptMinutes === null ? "–" : t("time.min", { n: s.avgAcceptMinutes })],
  ];
  return (
    <section aria-labelledby="totals" className="flex flex-col gap-4">
      <h2 id="totals" className="display text-2xl">{t("admin.totals")}</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-card bg-surface p-5 sm:grid-cols-4">
        {stats.map(([key, value]) => <div key={key}><dt className="text-muted">{t(key)}</dt><dd className="display text-3xl">{value}</dd></div>)}
      </dl>
      {s.events.length > 0 && (
        <details className="rounded-card bg-surface">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{t("admin.events")}</summary>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-4 pb-4">
            {s.events.map((e) => <div key={e.name} className="contents"><dt className="font-mono text-[0.9375rem]">{e.name}</dt><dd className="text-right font-semibold">{e.count}</dd></div>)}
          </dl>
        </details>
      )}
    </section>
  );
}

function ShopRow({ shop: s }: { shop: AdminShop }) {
  const queries = useQueryClient();
  const change = useMutation({
    mutationFn: (c: { verified?: boolean; hidden?: boolean }) => api.adminUpdateShop(s.id, c),
    onSuccess: () => Promise.all([queries.invalidateQueries({ queryKey: ["admin-shops"] }), queries.invalidateQueries({ queryKey: ["admin-stats"] })]),
    onError: () => toast(t("ui.error"), "stop"),
  });
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{s.name}</p>
        <p className="text-[0.9375rem] text-muted">{t(`type.${s.type}`)} · {s.area} · {s.phone} · {t("admin.joined", { day: day(s.createdAt) })}</p>
        <p className="mt-1 flex flex-wrap gap-1.5">
          <Tag tone={s.verified ? "ok" : "warn"}>{s.verified ? t("trust.verified") : t("trust.unverified")}</Tag>
          {s.hidden && <Tag tone="stop">{t("admin.hiddenTag", { n: s.wrongPartFlags })}</Tag>}
          {!s.hidden && s.wrongPartFlags > 0 && <Tag tone="warn">{t("admin.flags", { n: s.wrongPartFlags })}</Tag>}
          {s.rating !== null && <Tag><Star className="size-3.5 fill-current text-urgent" aria-hidden />{t("admin.rating", { n: s.rating.toFixed(1), count: s.ratingCount })}</Tag>}
          <Tag>{t("trust.orders", { n: s.completedOrders })}</Tag>
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        {!s.verified && <Button variant="ok" busy={change.isPending} onClick={() => change.mutate({ verified: true })}><BadgeCheck className="size-5" aria-hidden />{t("admin.verify")}</Button>}
        {s.hidden
          ? <Button variant="outline" busy={change.isPending} onClick={() => change.mutate({ hidden: false })}><Eye className="size-5" aria-hidden />{t("admin.show")}</Button>
          : <Button variant="danger" busy={change.isPending} onClick={() => change.mutate({ hidden: true })}><EyeOff className="size-5" aria-hidden />{t("admin.hide")}</Button>}
      </div>
    </li>
  );
}

function Shops() {
  const { data, isError, refetch } = useQuery({ queryKey: ["admin-shops"], queryFn: api.adminListShops });
  return (
    <section aria-labelledby="shops" className="flex flex-col gap-3">
      <div>
        <h2 id="shops" className="display text-2xl">{t("admin.shopsTitle")}</h2>
        <p className="text-muted">{t("admin.shopsIntro")}</p>
      </div>
      {isError ? <LoadError retry={() => void refetch()} /> : !data ? <Skeleton className="h-96" /> : (
        <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">{data.map((s) => <ShopRow key={s.id} shop={s} />)}</ul>
      )}
    </section>
  );
}

/** Verify shops and see the totals (A3, APP_SPEC section 11). The API checks ADMIN_EMAILS as well: this page only hides itself. */
export default function AdminPage() {
  const router = useRouter();
  const { data: session, isError, refetch } = useSession();
  useEffect(() => {
    if (session === null) router.replace(withNext("/login", "/admin"));
  }, [session, router]);
  if (!session) return <Splash error={isError && session === undefined} retry={() => void refetch()} />;
  return (
    <main id="main">
      <Page title={t("admin.title")} back wide>
        {!session.admin ? (
          <div className="flex max-w-[44rem] flex-col gap-4 rounded-card bg-surface p-6"><p>{t("admin.notAdmin")}</p><LinkButton href="/" variant="outline" className="self-start">{t("impact.home")}</LinkButton></div>
        ) : (
          <>
            <Totals />
            <Shops />
          </>
        )}
      </Page>
    </main>
  );
}
