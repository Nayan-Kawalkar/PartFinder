"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Check, List, Map as MapIcon, Siren, TriangleAlert } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { SellerMap, type MapPin } from "@/components/map";
import { PartLine } from "@/components/part";
import { SellerCard } from "@/components/seller-card";
import { BackButton } from "@/components/shell";
import { Button, Choice, LoadError, Sheet, Skeleton, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { partTitle, rupees } from "@/lib/format";
import { useFactory } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { SellerStock } from "@/lib/types";
import { useSendRequest } from "@/lib/use-send-request";

const RADII = [5000, 10_000, 25_000];

export default function ResultsPage() {
  const { partId } = useParams<{ partId: string }>();
  const [radiusM, setRadius] = useState(RADII[0]);
  const [wantSubs, setWantSubs] = useState<boolean | null>(null);
  const [view, setView] = useState<"map" | "list">("map");
  const [activeId, setActive] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [allowSubs, setAllowSubs] = useState(true);
  const factory = useFactory();
  const search = useQuery({ queryKey: ["search", partId, radiusM], queryFn: () => api.search({ partId, radiusM }), placeholderData: keepPreviousData });
  const send = useSendRequest();

  if (search.isError || factory.isError) return <div className="p-4"><LoadError retry={() => { void search.refetch(); void factory.refetch(); }} /></div>;
  if (!search.data || !factory.data) {
    return <div className="grid gap-3 p-4 lg:grid-cols-[28rem_1fr]"><Skeleton className="h-72 lg:order-2 lg:h-[90dvh]" /><div className="flex flex-col gap-3"><Skeleton className="h-20" /><Skeleton className="h-52" /><Skeleton className="h-52" /></div></div>;
  }

  const { part, exact, substitutes, askNearbyCount } = search.data;
  const showSubs = wantSubs ?? exact.length === 0; // C2: open by default only when the exact part is missing
  const exactIds = new Set(exact.map((s) => s.sellerId));
  const subSellers = new Map(substitutes.flatMap((x) => x.sellers.map((s): [string, SellerStock] => [s.sellerId, s])).filter(([id]) => !exactIds.has(id)).reverse());
  const toPin = (s: SellerStock, tone: MapPin["tone"]): MapPin => ({ id: s.sellerId, name: s.name, lat: s.lat, lng: s.lng, tone, factory: s.type === "factory", label: s.price === null ? t("price.call") : rupees(s.price) });
  const pins = [...exact.map((s) => toPin(s, "ok")), ...(showSubs ? [...subSellers.values()].map((s) => toPin(s, "warn")) : [])];
  const canAlert = (list: Iterable<SellerStock>) => [...list].filter((s) => !s.callOnly).length;
  const exactCount = canAlert(exact), subCount = canAlert(subSellers.values());
  const listedCount = exactCount + (allowSubs ? subCount : 0);
  const alerted = Math.min(10, exactCount + subCount + askNearbyCount); // BR-2; with substitutes off, those sellers are asked instead
  const next = RADII.find((r) => r > radiusM);

  const select = (id: string, fromMap = false) => {
    setActive(id);
    if (fromMap) document.querySelector(`[data-seller="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const card = (s: SellerStock, p = part) => <SellerCard key={p.id + s.sellerId} seller={s} part={p} area={factory.data.area} active={activeId === s.sellerId} onSelect={() => select(s.sellerId)} />;

  return (
    <div className="lg:grid lg:grid-cols-[28rem_minmax(0,1fr)]">
      <div className={clsx("h-[34dvh] min-h-60 lg:sticky lg:top-0 lg:order-2 lg:block lg:h-dvh", view === "list" && "hidden")}>
        <SellerMap center={factory.data} radiusM={radiusM} pins={pins} activeId={activeId} onSelect={(id) => select(id, true)} />
      </div>

      <div className="flex flex-col gap-4 px-4 pt-3 lg:min-h-dvh lg:pt-5">
        <header className="flex items-center gap-1">
          <BackButton />
          <h1 className="min-w-0 flex-1"><span className="sr-only">{t("results.title")}: </span><PartLine photo part={part} /></h1>
        </header>

        <div className="flex flex-col gap-1">
          <Choice hideLabel label={t("results.radius")} value={radiusM} onChange={setRadius} options={RADII.map((r) => ({ value: r, label: `${r / 1000} km` }))} />
          {substitutes.length > 0 && <Switch label={t("results.showSubs")} checked={showSubs} onChange={setWantSubs} />}
        </div>

        <div className={clsx("flex flex-1 flex-col gap-7 pb-6 transition-opacity", search.isPlaceholderData && "opacity-50")} aria-busy={search.isPlaceholderData}>
          <section>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="display text-2xl">{exact.length ? t("results.exact", { n: exact.length }) : t("results.none", { km: radiusM / 1000 })}</h2>
              <Button variant="ghost" className="-mr-3 shrink-0 px-3 lg:hidden" onClick={() => setView(view === "map" ? "list" : "map")}>{view === "map" ? <List className="size-5" aria-hidden /> : <MapIcon className="size-5" aria-hidden />}{view === "map" ? t("results.list") : t("results.map")}</Button>
            </div>
            {exact.length ? <ul className="flex flex-col gap-3">{exact.map((s) => card(s))}</ul> : (
              <div className="flex flex-col gap-3">
                <p className="text-muted">{askNearbyCount ? t("results.askHint", { n: askNearbyCount }) : t("results.widenHint")}</p>
                {next && <Button variant="outline" className="self-start" onClick={() => setRadius(next)}>{t("results.widen", { km: next / 1000 })}</Button>}
              </div>
            )}
          </section>

          {showSubs && substitutes.map((x) => (
            <section key={x.part.id} aria-label={t("sub.label", { part: partTitle(x.part) })} className="flex flex-col gap-3">
              <div className="rounded-card border-2 border-warn bg-warn-soft p-4">
                <p className="mb-2 font-semibold text-warn">{t("sub.title")}</p>
                <PartLine photo part={x.part} />
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                  {x.matchReasons.map((m) => <li key={m} className="flex items-center gap-1.5"><Check className="size-4 shrink-0 text-ok" strokeWidth={3} aria-label={t("sub.matches")} />{m}</li>)}
                </ul>
                {x.warnings.map((w) => <p key={w} className="mt-2 flex gap-2 font-semibold text-warn"><TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{w}</p>)}
                <p className="mt-2 flex gap-2 text-warn"><TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{t("sub.check")}</p>
              </div>
              <ul className="flex flex-col gap-3">{x.sellers.map((s) => card(s, x.part))}</ul>
            </section>
          ))}
        </div>

        <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-paper p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button variant="urgent" big full disabled={alerted === 0} onClick={() => setSheet(true)}><Siren aria-hidden />{alerted ? t("results.send", { n: alerted }) : t("results.sendNone")}</Button>
        </div>
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} title={t("send.title")}>
        <PartLine photo part={part} />
        <Switch label={t("send.subs")} hint={t("send.subsHint")} checked={allowSubs} onChange={setAllowSubs} />
        <dl className="grid grid-cols-3 divide-x divide-line rounded-card border border-line text-center">
          {([[t("send.listed"), Math.min(alerted, listedCount)], [t("send.ask"), Math.max(0, alerted - listedCount)], [t("send.radius"), `${radiusM / 1000} km`]] as const).map(([k, v]) => (
            <div key={k} className="flex flex-col-reverse justify-end p-3"><dt className="text-sm leading-tight text-muted">{k}</dt><dd className="display text-3xl">{v}</dd></div>
          ))}
        </dl>
        <p className="text-muted">{t("send.explain")}</p>
        <Button variant="urgent" big full busy={send.isPending} onClick={() => send.mutate({ partId: part.id, allowSubstitutes: allowSubs, radiusM })}>{t("send.go", { n: alerted })}</Button>
      </Sheet>
    </div>
  );
}
