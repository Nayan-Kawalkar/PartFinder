"use client";
import { ChevronRight, Wrench } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bearing } from "@/components/bearing";
import { Andon, DowntimeMeter, type Lamp } from "@/components/meter";
import { PartLine } from "@/components/part";
import { Button, LinkButton, LoadError, Skeleton, Tag, toast } from "@/components/ui";
import { USE_MOCKS } from "@/lib/api";
import { setBreakdown, useBreakdown } from "@/lib/breakdown";
import { partTitle } from "@/lib/format";
import { useFactory, useRequests } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Part } from "@/lib/types";

export default function Home() {
  const router = useRouter();
  const breakdown = useBreakdown();
  const factory = useFactory();
  const requests = useRequests();
  if (factory.isError || requests.isError) return <div className="p-4"><LoadError retry={() => { void factory.refetch(); void requests.refetch(); }} /></div>;
  if (!factory.data || !requests.data) return <div className="flex flex-col gap-4 p-4"><Skeleton className="h-96" /><Skeleton className="h-24" /></div>;

  const active = requests.data.filter((r) => r.status === "open" || r.status === "accepted");
  const waiting = active.filter((r) => r.status === "open");
  const lamp: Lamp = breakdown || waiting.length ? "stop" : active.length ? "wait" : "run";
  const since = breakdown?.startedAt ?? waiting[0]?.breakdownStartedAt ?? active[0]?.breakdownStartedAt;
  const recent = [...new Map(requests.data.flatMap((r): [string, Part][] => (r.part ? [[r.part.id, r.part]] : []))).values()].slice(0, 4);

  const report = () => {
    if (!breakdown) setBreakdown({ startedAt: new Date().toISOString(), machineId: null });
    router.push("/scan");
  };

  return (
    <div className="mx-auto max-w-6xl lg:px-8 lg:py-8">
      <section className="on-panel relative isolate overflow-hidden bg-panel text-white lg:rounded-2xl">
        <Bearing running={lamp === "run"} className="absolute -right-24 -top-12 -z-10 size-72 sm:right-4 sm:top-6 sm:size-80 lg:right-12 lg:top-1/2 lg:size-[25rem] lg:-translate-y-1/2" />
        <div className="flex min-h-[27rem] flex-col justify-between gap-8 bg-linear-to-r from-panel from-35% to-panel/10 p-5 sm:to-transparent lg:min-h-[30rem] lg:p-10">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-lg font-semibold">{factory.data.name}</p>
              <p className="text-panel-muted">{factory.data.area}</p>
            </div>
            {USE_MOCKS && <Link href="/demo" className="grid min-h-12 place-items-center rounded-control bg-panel/85 px-3 text-sm font-semibold underline underline-offset-4 lg:hidden">{t("demo.badge")}</Link>}
          </div>
          <div className="flex flex-col gap-6 lg:max-w-lg">
            <div>
              <div className="flex items-center gap-3">
                <Andon lit={lamp} />
                <h1 className="display max-w-[11ch] text-[2.75rem] lg:text-6xl">{t(`home.${lamp}`)}</h1>
              </div>
              {since && <div className="mt-5"><DowntimeMeter startedAt={since} perHour={factory.data.downtimeCostPerHour} /></div>}
            </div>
            <div className="flex flex-col gap-2">
              <Button variant="urgent" big full onClick={report} className="min-h-16 text-xl"><Wrench aria-hidden />{breakdown ? t("home.continue") : t("home.report")}</Button>
              {breakdown && <Button variant="panel" onClick={() => { setBreakdown(null); toast(t("home.cleared")); }}>{t("home.running")}</Button>}
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-8 px-4 py-6 lg:px-0 lg:py-8">
        <section aria-labelledby="active">
          <h2 id="active" className="display mb-3 text-2xl">{t("home.active")}</h2>
          {active.length === 0 ? <p className="text-muted">{t("home.empty")}</p> : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {active.map((r) => (
                <li key={r.id}>
                  <Link href={`/request/${r.id}`} className="flex items-center justify-between gap-3 rounded-card bg-surface p-4 transition-colors hover:bg-brand-soft">
                    <span className="min-w-0">
                      <span className="display block truncate text-xl">{r.part ? partTitle(r.part) : t("unknown.title")}</span>
                      <span className="my-1.5 block"><Tag tone={r.status === "open" ? "stop" : "warn"}>{t(`status.${r.status}`)}</Tag></span>
                      <DowntimeMeter size="sm" startedAt={r.breakdownStartedAt} perHour={factory.data.downtimeCostPerHour} />
                    </span>
                    <ChevronRight className="shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        {recent.length > 0 && (
          <section aria-labelledby="recent">
            <h2 id="recent" className="display mb-3 text-2xl">{t("home.recent")}</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {recent.map((p) => <li key={p.id}><LinkButton variant="outline" full href={`/results/${p.id}`} className="justify-start border-line py-2"><PartLine part={p} /></LinkButton></li>)}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
