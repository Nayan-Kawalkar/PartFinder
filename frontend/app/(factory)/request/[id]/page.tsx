"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Check, CheckCheck, Navigation, PackageCheck, Star, X } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bearing } from "@/components/bearing";
import { SellerMap, type MapPin } from "@/components/map";
import { Andon, DowntimeMeter } from "@/components/meter";
import { ContactButtons, SellerTypeTag } from "@/components/seller-card";
import { BackButton } from "@/components/shell";
import { Button, buttonClass, LinkButton, LoadError, Sheet, Skeleton, Tag, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { setBreakdown } from "@/lib/breakdown";
import { directionsLink, duration, km, moneyLost, moneySaved, partTitle, rupees } from "@/lib/format";
import { useFactory, useRequestLive } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Factory, PartRequest, SellerResponse } from "@/lib/types";
import { useSendRequest } from "@/lib/use-send-request";

export default function RequestPage() {
  const { id } = useParams<{ id: string }>();
  const request = useRequestLive(id);
  const factory = useFactory();
  const before = useRef<string | null>(null);
  const r = request.data;
  const winner = r?.responses.find((x) => x.sellerId === r.acceptedSellerId);

  // The engineer may have the phone in a pocket: buzz when a seller accepts while this page is open.
  useEffect(() => {
    if (!r) return;
    if (before.current === "open" && r.status === "accepted" && winner) {
      toast(t("request.acceptedToast", { seller: winner.name, eta: winner.etaMinutes ?? "" }));
      navigator.vibrate?.([200, 100, 200]);
    }
    before.current = r.status;
  }, [r, winner]);

  if (request.isError || factory.isError) return <div className="p-4"><LoadError retry={() => { void request.refetch(); void factory.refetch(); }} /></div>;
  if (!r || !factory.data) return <div className="flex flex-col gap-4 p-4"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>;
  if (r.status === "delivered") return <Impact request={r} factory={factory.data} />;
  return <Live request={r} factory={factory.data} winner={winner} />;
}

function Live({ request: r, factory, winner }: { request: PartRequest; factory: Factory; winner?: SellerResponse }) {
  const router = useRouter();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const resend = useSendRequest();
  const onError = () => toast(t("ui.error"), "stop");
  const received = useMutation({ mutationFn: () => api.markReceived(r.id), onError });
  const cancel = useMutation({
    mutationFn: () => api.cancelRequest(r.id),
    onError,
    onSuccess: () => {
      setBreakdown({ startedAt: r.breakdownStartedAt, machineId: r.machineId }); // the machine is still down, so keep the meter running
      toast(t("request.cancelled"));
      router.push("/");
    },
  });
  const open = r.status === "open";
  const accepted = r.status === "accepted";
  const pins: MapPin[] = r.responses.map((s) => ({
    id: s.sellerId, name: s.name, lat: s.lat, lng: s.lng, factory: s.type === "factory",
    tone: s.status === "accepted" ? "ok" : s.status === "declined" || s.status === "too_late" ? "idle" : "warn",
    label: s.status === "accepted" ? t("map.coming") : s.status === "declined" ? t("response.no") : s.status === "viewed" ? t("response.viewedShort") : t("response.alerted"),
  }));
  const order = { accepted: 0, viewed: 1, notified: 2, too_late: 3, declined: 4 };
  const wider = r.radiusM < 10_000 ? 10_000 : 25_000;

  return (
    <div className="lg:grid lg:h-dvh lg:grid-cols-[30rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col lg:overflow-y-auto">
        <section className={clsx("on-panel p-5 pt-3 text-white transition-colors duration-700", accepted ? "bg-panel" : "bg-[#5c1216]")}>
          <div className="mb-3 flex items-center gap-1"><BackButton panel /><p className="min-w-0 truncate font-semibold">{r.part ? partTitle(r.part) : t("unknown.title")}{r.machineName && ` · ${r.machineName}`}</p></div>
          <DowntimeMeter startedAt={r.breakdownStartedAt} perHour={factory.downtimeCostPerHour} />
          <div className="mt-5 flex items-center gap-3"><Andon lit={accepted ? "wait" : "stop"} /><h1 role="status" className="display text-3xl">{accepted && winner ? (winner.fulfilment === "pickup" ? t("request.pickup") : t("request.coming", { eta: winner.etaMinutes ?? "" })) : t(`request.${r.status === "expired" ? "expired" : r.status === "cancelled" ? "cancelledTitle" : "waiting"}`)}</h1></div>
        </section>

        {accepted && winner && (
          <section aria-label={t("request.acceptedBy")} className="flex animate-rise flex-col gap-4 border-b-4 border-ok bg-surface p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="display text-2xl">{winner.name}</h2>
                <p className="text-muted">{km(winner.distanceM)} · {winner.area}</p>
                <div className="mt-2 flex flex-wrap gap-1.5"><SellerTypeTag type={winner.type} />{winner.condition && <Tag>{t(`condition.${winner.condition}`)}</Tag>}{winner.fulfilment && <Tag tone="ok">{t(`fulfil.${winner.fulfilment}`)}</Tag>}</div>
              </div>
              {winner.price !== null && <p className="shrink-0 text-right"><span className="display block text-4xl">{rupees(winner.price)}</span><span className="text-sm text-muted">{t("price.gst")}</span></p>}
            </div>
            {winner.offeredPart && winner.offeredPart.id !== r.part?.id && <p className="rounded-control bg-warn-soft p-3 font-semibold text-warn">{t("request.substitute", { part: partTitle(winner.offeredPart) })} {t("sub.check")}</p>}
            <ContactButtons phone={winner.phone} part={winner.offeredPart ?? r.part} area={factory.area} />
            <a className={buttonClass({ variant: "outline" })} href={directionsLink(winner.lat, winner.lng)} target="_blank" rel="noreferrer"><Navigation className="size-5" aria-hidden />{t("contact.directions")}</a>
            <Button variant="ok" big full busy={received.isPending} onClick={() => received.mutate()}><PackageCheck aria-hidden />{t("request.received")}</Button>
          </section>
        )}

        {r.status === "expired" && (
          <section className="flex flex-col gap-3 bg-surface p-5">
            <p>{t("request.expiredHint")}</p>
            <Button variant="urgent" big full busy={resend.isPending} onClick={() => resend.mutate({ partId: r.part?.id ?? null, description: r.description ?? undefined, photoUrl: r.photoUrl, machineId: r.machineId, allowSubstitutes: r.allowSubstitutes, radiusM: wider, breakdownStartedAt: r.breakdownStartedAt })}>{t("request.resend", { km: wider / 1000 })}</Button>
            {r.part && <LinkButton variant="outline" big href={`/results/${r.part.id}`}>{t("request.callSellers")}</LinkButton>}
          </section>
        )}

        <section className="flex flex-col gap-4 p-5">
          {r.description && <p className="rounded-card bg-surface p-4">{r.description}</p>}
          <h2 className="display text-2xl">{t("request.alerted", { n: r.responses.length })}</h2>
          <ul aria-live="polite" className="divide-y divide-line overflow-hidden rounded-card bg-surface">
            {[...r.responses].sort((a, b) => order[a.status] - order[b.status] || a.distanceM - b.distanceM).map((s) => <Reply key={s.sellerId} s={s} />)}
          </ul>
          {(open || accepted) && <Button variant="danger" className="-ml-4 self-start" onClick={() => setConfirmCancel(true)}>{t("request.cancel")}</Button>}
        </section>
      </div>

      <div className="h-80 lg:h-dvh"><SellerMap center={factory} radiusM={r.radiusM} pins={pins} activeId={r.acceptedSellerId} searching={open} /></div>

      <Sheet open={confirmCancel} onClose={() => setConfirmCancel(false)} title={t("request.cancelAsk")}>
        <p>{t("request.cancelHint")}</p>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" big onClick={() => setConfirmCancel(false)}>{t("request.keep")}</Button>
          <Button big variant="stop" busy={cancel.isPending} onClick={() => cancel.mutate()}>{t("request.cancelYes")}</Button>
        </div>
      </Sheet>
    </div>
  );
}

function Reply({ s }: { s: SellerResponse }) {
  const Icon = { accepted: Check, viewed: CheckCheck, notified: Check, declined: X, too_late: X }[s.status];
  const tone = s.status === "accepted" ? "bg-ok text-white" : s.status === "viewed" ? "bg-warn-soft text-warn" : "bg-paper text-muted";
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className={clsx("grid size-9 shrink-0 place-items-center rounded-full transition-colors", tone)}><Icon className="size-5" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{s.name}</span>
        <span className="block text-[0.9375rem] text-muted">{km(s.distanceM)} · {s.kind === "ask" ? t("response.ask") : t("response.listed")}{s.wave === 2 && ` · ${t("response.wave2")}`}</span>
      </span>
      <span className="shrink-0 text-right text-[0.9375rem] font-semibold">{t(`response.${s.status}`)}</span>
    </li>
  );
}

/** Once per delivered request (J3). Two wrong-part flags hide a shop until an admin checks it. */
function RateSeller({ request: r }: { request: PartRequest }) {
  const queries = useQueryClient();
  const [stars, setStars] = useState(0);
  const [wrongPart, setWrongPart] = useState(false);
  const seller = r.responses.find((x) => x.sellerId === r.acceptedSellerId);
  const send = useMutation({
    mutationFn: () => api.rateRequest(r.id, { stars, wrongPart }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["request", r.id] }),
    onError: () => toast(t("ui.error"), "stop"),
  });
  if (!seller || r.rating === undefined) return null; // undefined: an older server without ratings
  if (r.rating) {
    return (
      <p className="flex items-center gap-2 rounded-card bg-panel-2 p-4 text-panel-muted">
        <Star className="size-5 fill-current text-urgent" aria-hidden />{t("rate.thanks", { seller: seller.name })}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-card bg-panel-2 p-4">
      <fieldset>
        <legend className="mb-1 font-semibold">{t("rate.title", { seller: seller.name })}</legend>
        <div className="-ml-2 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="grid size-12 cursor-pointer place-items-center rounded-control has-focus-visible:outline-3 has-focus-visible:outline-white">
              <input type="radio" name="stars" className="sr-only" checked={stars === n} onChange={() => setStars(n)} aria-label={t("rate.stars", { n })} />
              <Star className={clsx("size-8 transition-colors", n <= stars ? "fill-current text-urgent" : "text-panel-muted")} aria-hidden />
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-12 cursor-pointer items-center gap-3">
        <input type="checkbox" checked={wrongPart} onChange={(e) => setWrongPart(e.target.checked)} className="size-5 accent-urgent" />
        <span>{t("rate.wrongPart")}</span>
      </label>
      <Button variant="outline" disabled={!stars} busy={send.isPending} onClick={() => send.mutate()}>{t("rate.send")}</Button>
    </div>
  );
}

function Impact({ request: r, factory }: { request: PartRequest; factory: Factory }) {
  const ms = Date.parse(r.resolvedAt ?? r.breakdownStartedAt) - Date.parse(r.breakdownStartedAt);
  return (
    <div className="on-panel relative isolate flex min-h-dvh flex-col justify-end overflow-hidden bg-panel text-white">
      <Bearing running className="absolute left-1/2 top-6 -z-10 size-[min(44dvh,28rem)] -translate-x-1/2 lg:left-auto lg:right-[6%] lg:top-1/2 lg:size-[min(70dvh,38rem)] lg:-translate-y-1/2 lg:translate-x-0" />
      <div className="flex animate-rise flex-col gap-6 bg-linear-to-t from-panel from-70% to-transparent p-5 pt-24 lg:my-auto lg:max-w-xl lg:bg-none lg:p-14">
        <div className="flex items-center gap-3"><Andon lit="run" /><h1 className="display text-5xl lg:text-7xl">{t("impact.title")}</h1></div>
        {r.part && <p className="text-lg text-panel-muted">{partTitle(r.part)}{r.machineName && ` · ${r.machineName}`}</p>}
        <div><p className="text-panel-muted">{t("impact.saved")}</p><p className="display text-7xl text-[#57e58d] lg:text-8xl">{rupees(moneySaved(ms, factory.downtimeCostPerHour, factory.typicalWaitHours))}</p><p className="mt-1 text-panel-muted">{t("impact.basis", { h: factory.typicalWaitHours, cost: rupees(factory.downtimeCostPerHour) })}</p></div>
        <dl className="grid grid-cols-2 gap-4 border-t border-white/20 pt-4">
          <div><dt className="text-panel-muted">{t("impact.downtime")}</dt><dd className="display text-3xl">{duration(ms)}</dd></div>
          <div><dt className="text-panel-muted">{t("impact.lost")}</dt><dd className="display text-3xl">{rupees(moneyLost(ms, factory.downtimeCostPerHour))}</dd></div>
        </dl>
        <RateSeller request={r} />
        <LinkButton href="/" variant="urgent" big full>{t("impact.home")}</LinkButton>
      </div>
    </div>
  );
}
