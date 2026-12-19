"use client";
import { useMutation } from "@tanstack/react-query";
import { BarChart3, ChevronRight, Download } from "lucide-react";
import Link from "next/link";
import { Page } from "@/components/shell";
import { Button, LoadError, Skeleton, Tag, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { day, duration, moneySaved, partTitle, rupees } from "@/lib/format";
import { useFactory, useRequests } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { PartRequest } from "@/lib/types";

const downtime = (r: PartRequest) => Date.parse(r.resolvedAt ?? r.createdAt) - Date.parse(r.breakdownStartedAt);

/** Every request as a CSV file for the maintenance records (J4). */
function DownloadCsv() {
  const save = useMutation({
    mutationFn: api.exportRequests,
    onSuccess: (blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `partfinder-requests-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    onError: () => toast(t("ui.error"), "stop"),
  });
  return <Button variant="outline" busy={save.isPending} onClick={() => save.mutate()}><Download className="size-5" aria-hidden />{t("history.csv")}</Button>;
}

export default function HistoryPage() {
  const requests = useRequests();
  const factory = useFactory();
  if (requests.isError || factory.isError) {
    return <Page title={t("history.title")}><LoadError retry={() => { void requests.refetch(); void factory.refetch(); }} /></Page>;
  }
  if (!requests.data || !factory.data) return <Page title={t("history.title")}><Skeleton className="h-72" /></Page>;

  const { downtimeCostPerHour: cost, typicalWaitHours: wait } = factory.data;
  const past = requests.data.filter((r) => r.resolvedAt || r.status === "expired");
  const done = past.filter((r) => r.status === "delivered");
  return (
    <Page title={t("history.title")} action={past.length > 0 && <DownloadCsv />}>
      <Link href="/insights" className="flex items-center gap-3 rounded-card bg-surface p-4 hover:bg-brand-soft">
        <BarChart3 className="size-6 shrink-0 text-brand" aria-hidden />
        <span className="min-w-0 flex-1"><span className="block font-semibold">{t("insights.title")}</span><span className="block text-[0.9375rem] text-muted">{t("insights.link")}</span></span>
        <ChevronRight className="shrink-0 text-muted" aria-hidden />
      </Link>
      {done.length > 0 && (
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-muted">{t("history.saved")}</dt>
            <dd className="display text-4xl text-ok lg:text-5xl">{rupees(done.reduce((n, r) => n + moneySaved(downtime(r), cost, wait), 0))}</dd>
          </div>
          <div>
            <dt className="text-muted">{t("history.average")}</dt>
            <dd className="display text-4xl lg:text-5xl">{duration(done.reduce((n, r) => n + downtime(r), 0) / done.length)}</dd>
          </div>
        </dl>
      )}
      {past.length === 0 ? <p className="text-muted">{t("history.empty")}</p> : (
        <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">
          {past.map((r) => {
            const seller = r.responses.find((x) => x.sellerId === r.acceptedSellerId);
            return (
              <li key={r.id}>
                <Link href={`/request/${r.id}`} className="flex items-center gap-3 p-4 hover:bg-brand-soft">
                  <span className="min-w-0 flex-1">
                    <span className="display block truncate text-xl">{r.part ? partTitle(r.part) : t("unknown.title")}</span>
                    <span className="block text-[0.9375rem] text-muted">{day(r.createdAt)}{r.machineName && ` · ${r.machineName}`}</span>
                    {r.status === "delivered" && seller && <span className="block text-[0.9375rem]">{seller.name}{seller.price !== null && ` · ${rupees(seller.price)}`}</span>}
                  </span>
                  <span className="shrink-0 text-right">
                    {r.status === "delivered" ? (
                      <>
                        <span className="display block text-xl">{duration(downtime(r))}</span>
                        <span className="text-sm text-muted">{t("history.down")}</span>
                      </>
                    ) : <Tag>{t(`status.${r.status}`)}</Tag>}
                  </span>
                  <ChevronRight className="shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
