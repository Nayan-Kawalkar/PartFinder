"use client";
import { useMutation } from "@tanstack/react-query";
import { ChevronRight, CircleHelp, MapPin, Navigation, Phone, Send, TimerOff } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PartLine } from "@/components/part";
import { Photo } from "@/components/photo";
import { Page } from "@/components/shell";
import { Button, buttonClass, Choice, Field, LoadError, Sheet, Skeleton, Switch, Tag, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { ago, clock, directionsLink, km, partTitle, rupees, telLink } from "@/lib/format";
import { useIncoming, useNow, useSeller } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Fulfilment, IncomingRequest, Part } from "@/lib/types";
import { priceError } from "@/lib/validate";

export default function DashboardPage() {
  const incoming = useIncoming();
  const seller = useSeller();
  const [accepting, setAccepting] = useState<IncomingRequest | null>(null);
  if (incoming.isError || seller.isError) {
    return <Page title={t("seller.title")}><LoadError retry={() => { void incoming.refetch(); void seller.refetch(); }} /></Page>;
  }
  if (!incoming.data || !seller.data) return <Page title={t("seller.title")}><Skeleton className="h-64" /></Page>;

  const all = incoming.data;
  const fresh = all.filter((r) => r.state === "new");
  const won = all.filter((r) => r.state === "won");
  const rest = all.filter((r) => r.state !== "new" && r.state !== "won");
  const sold = all.filter((r) => r.state === "won" || r.state === "delivered");
  const stats = [
    { key: "seller.received", value: all.length },
    { key: "seller.accepted", value: sold.length },
    { key: "seller.revenue", value: rupees(sold.reduce((n, r) => n + (r.price ?? 0), 0)) },
  ] as const;

  return (
    <Page wide title={seller.data.name} intro={seller.data.area}>
      {!seller.data.telegramConnected && (
        <Link href="/dashboard/profile" className="flex items-center gap-3 rounded-card bg-[#ffd98a] p-4 font-semibold transition-colors hover:bg-[#ffcf6b]">
          <Send className="size-6 shrink-0" aria-hidden /><span className="flex-1">{t("telegram.banner")}</span><ChevronRight className="shrink-0" aria-hidden />
        </Link>
      )}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <section aria-labelledby="new">
            <h2 id="new" className="display mb-3 text-2xl">{t("seller.new", { n: fresh.length })}</h2>
            {fresh.length === 0 ? <p className="rounded-card bg-surface p-6 text-muted">{t("seller.none")}</p> : (
              <ul aria-live="polite" className="flex flex-col gap-4">{fresh.map((r) => <NewRequest key={r.id} r={r} onAccept={() => setAccepting(r)} />)}</ul>
            )}
          </section>
          {won.length > 0 && (
            <section aria-labelledby="won">
              <h2 id="won" className="display mb-3 text-2xl">{t("seller.deliver")}</h2>
              <ul className="flex flex-col gap-4">{won.map((r) => <WonRequest key={r.id} r={r} />)}</ul>
            </section>
          )}
        </div>
        <aside className="flex flex-col gap-8">
          <dl className="grid grid-cols-3 gap-3 lg:grid-cols-1 lg:gap-5">
            {stats.map((s) => (
              <div key={s.key}><dt className="text-[0.9375rem] text-muted">{t(s.key)}</dt><dd className="display text-3xl lg:text-4xl">{s.value}</dd></div>
            ))}
          </dl>
          {rest.length > 0 && (
            <section aria-labelledby="past">
              <h2 id="past" className="display mb-2 text-2xl">{t("seller.earlier")}</h2>
              <ul className="divide-y divide-line">
                {rest.slice(0, 8).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{r.part ? partTitle(r.part) : t("unknown.title")}</span>
                      <span className="text-sm text-muted">{ago(r.createdAt)}</span>
                    </span>
                    <Tag tone={r.state === "delivered" ? "ok" : "plain"}>{t(`state.${r.state}`)}</Tag>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
      <Sheet open={!!accepting} onClose={() => setAccepting(null)} title={accepting?.kind === "ask" ? t("accept.have") : t("accept.title")}>
        {accepting && <AcceptForm r={accepting} done={() => setAccepting(null)} />}
      </Sheet>
    </Page>
  );
}

/** The part a factory needs. One that is not in the catalog has only the engineer's words and photo, shown uncropped so the markings can be read. */
function Wanted({ r, part }: { r: IncomingRequest; part: Part | null }) {
  if (part) return <PartLine photo part={part} />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg font-semibold">{r.description}</p>
      <Photo src={r.photoUrl} alt={t("scan.photoAlt")} className="max-h-56 w-full rounded-control bg-paper object-contain" />
    </div>
  );
}

function NewRequest({ r, onAccept }: { r: IncomingRequest; onAccept: () => void }) {
  const now = useNow();
  const decline = useMutation({ mutationFn: () => api.declineRequest(r.id), onError: () => toast(t("ui.error"), "stop") });
  const ask = r.kind === "ask";
  return (
    <li className="animate-rise overflow-hidden rounded-card bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-[#5c1216] px-4 py-2.5 text-white">
        <span className="flex items-center gap-2 font-semibold"><TimerOff className="size-5" aria-hidden />{t("seller.stopped")}</span>
        <span className="display text-2xl tabular-nums">{clock(now - Date.parse(r.breakdownStartedAt))}</span>
      </div>
      <div className="flex flex-col gap-4 p-4">
        {ask && <p className="flex items-center gap-2 font-semibold text-brand"><CircleHelp className="size-5" aria-hidden />{t("seller.doYouHave")}</p>}
        <Wanted r={r} part={r.part} />
        {r.offeredPart && r.offeredPart.id !== r.part?.id && (
          <p className="rounded-control bg-warn-soft p-3 font-semibold text-warn">{t("seller.yourSubstitute", { part: partTitle(r.offeredPart) })}</p>
        )}
        <p className="flex items-center gap-2 text-muted">
          <MapPin className="size-5 shrink-0" aria-hidden />{t("seller.away", { area: r.area, km: km(r.distanceM) })} · {ago(r.createdAt, now)}
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
          <Button big variant="outline" className="px-2" busy={decline.isPending} onClick={() => decline.mutate()}>{ask ? t("seller.no") : t("seller.decline")}</Button>
          <Button big variant="ok" className="px-2" onClick={onAccept}>{ask ? t("seller.haveIt") : t("seller.accept")}</Button>
        </div>
      </div>
    </li>
  );
}

function WonRequest({ r }: { r: IncomingRequest }) {
  const d = r.delivery;
  const part = r.offeredPart ?? r.part;
  return (
    <li className="flex flex-col gap-4 rounded-card border-2 border-ok bg-surface p-4">
      <Wanted r={r} part={part} />
      <p className="flex flex-wrap gap-1.5">
        {r.price !== null && <Tag tone="ok">{rupees(r.price)}</Tag>}
        {r.etaMinutes && <Tag tone="ok">{t("seller.within", { n: r.etaMinutes })}</Tag>}
        {r.fulfilment && <Tag>{t(`fulfil.${r.fulfilment}`)}</Tag>}
      </p>
      {d && (
        <>
          <address className="not-italic">
            <span className="block text-lg font-semibold">{d.factoryName}</span>
            {d.address}
            <span className="block text-muted">{d.contactName} · {d.phone}</span>
          </address>
          <div className="grid grid-cols-2 gap-3">
            <a className={buttonClass({ variant: "outline" })} href={telLink(d.phone)}><Phone className="size-5" aria-hidden />{t("contact.call")}</a>
            <a className={buttonClass()} href={directionsLink(d.lat, d.lng)} target="_blank" rel="noreferrer"><Navigation className="size-5" aria-hidden />{t("contact.directions")}</a>
          </div>
        </>
      )}
    </li>
  );
}

const ETAS = [15, 30, 60, 120];

function AcceptForm({ r, done }: { r: IncomingRequest; done: () => void }) {
  const [price, setPrice] = useState(r.price ? String(r.price) : "");
  const [eta, setEta] = useState(30);
  const [fulfilment, setFulfilment] = useState<Fulfilment>("deliver");
  const part = r.offeredPart ?? r.part;
  const canAdd = r.kind === "ask" && !!r.part;
  const [addToStock, setAdd] = useState(canAdd);
  const [tried, setTried] = useState(false);
  const error = priceError(price);
  const accept = useMutation({
    mutationFn: () => api.acceptRequest(r.id, { price: Number(price), etaMinutes: eta, fulfilment, addToStock }),
    onSuccess: (won) => {
      toast(won ? t("accept.won") : t("accept.late"), won ? "ok" : "stop");
      done();
    },
    onError: () => toast(t("ui.error"), "stop"),
  });
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!error) accept.mutate();
      }}
    >
      {part ? <PartLine photo part={part} /> : <p className="text-lg font-semibold">{r.description}</p>}
      <Choice label={t("accept.how")} value={fulfilment} onChange={setFulfilment} options={[{ value: "deliver", label: t("fulfil.deliver") }, { value: "pickup", label: t("fulfil.pickup") }]} />
      <Choice label={fulfilment === "deliver" ? t("accept.etaDeliver") : t("accept.etaPickup")} value={eta} onChange={setEta} options={ETAS.map((n) => ({ value: n, label: n < 60 ? t("time.min", { n }) : t("time.hour", { n: n / 60 }) }))} />
      <Field label={t("accept.price")} hint={t("price.gst")} error={tried ? error : undefined}>
        <input className="field display min-h-14 text-3xl" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={tried && !!error} />
      </Field>
      {canAdd && <Switch label={t("accept.addStock")} hint={t("accept.addStockHint")} checked={addToStock} onChange={setAdd} />}
      <Button type="submit" variant="ok" big full busy={accept.isPending}>{t("accept.go")}</Button>
    </form>
  );
}
