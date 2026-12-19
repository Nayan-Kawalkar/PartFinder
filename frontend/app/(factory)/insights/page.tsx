"use client";
import { useQuery } from "@tanstack/react-query";
import { Page } from "@/components/shell";
import { ShortagePanel } from "@/components/shortage";
import { LoadError, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { duration, rupees } from "@/lib/format";
import { t } from "@/lib/i18n";

const MIN = 60_000;

/** This factory's last 30 days (G2), then where parts are short across the region (G1). */
export default function InsightsPage() {
  const { data: s, isError, refetch } = useQuery({ queryKey: ["stats"], queryFn: api.getStats });
  const stat = (label: string, value: string, big?: boolean) => (
    <div className={big ? "col-span-2 sm:col-span-1" : undefined}>
      <dt className="text-muted">{label}</dt>
      <dd className={big ? "display text-5xl text-ok" : "display text-3xl"}>{value}</dd>
    </div>
  );
  return (
    <Page title={t("insights.title")} intro={t("insights.intro")} back wide>
      <section aria-labelledby="month" className="max-w-[44rem]">
        <h2 id="month" className="display mb-3 text-2xl">{t("insights.month", { n: s?.days ?? 30 })}</h2>
        {isError ? <LoadError retry={() => void refetch()} /> : !s ? <Skeleton className="h-40" /> : !s.requests ? <p className="text-muted">{t("insights.empty")}</p> : (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-card bg-surface p-5 sm:grid-cols-3">
            {stat(t("history.saved"), rupees(s.savedInr), true)}
            {stat(t("insights.requests"), String(s.requests))}
            {stat(t("insights.delivered"), String(s.delivered))}
            {stat(t("insights.firstAccept"), s.avgAcceptMinutes === null ? "–" : duration(s.avgAcceptMinutes * MIN))}
            {stat(t("history.average"), s.avgDowntimeMinutes === null ? "–" : duration(s.avgDowntimeMinutes * MIN))}
            {stat(t("insights.expired"), String(s.expired))}
          </dl>
        )}
      </section>
      <ShortagePanel />
    </Page>
  );
}
