"use client";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Pencil } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PartLine } from "@/components/part";
import { Page } from "@/components/shell";
import { LinkButton, LoadError, Skeleton, Tag } from "@/components/ui";
import { api } from "@/lib/api";
import { setBreakdown, useBreakdown } from "@/lib/breakdown";
import { day, duration, partTitle } from "@/lib/format";
import { useRequests } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Part, PartRequest } from "@/lib/types";

/** Every request sent for this machine, newest first (F3). Shows which parts keep failing. */
function MachineHistory({ machineId }: { machineId: string }) {
  const { data } = useRequests();
  if (!data) return null;
  const list = data.filter((r) => r.machineId === machineId);
  const down = (r: PartRequest) => Date.parse(r.resolvedAt!) - Date.parse(r.breakdownStartedAt);
  return (
    <section aria-labelledby="machine-history">
      <h2 id="machine-history" className="display mb-3 text-2xl">{t("machines.history")}</h2>
      {!list.length ? <p className="text-muted">{t("machines.noHistory")}</p> : (
        <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">
          {list.map((r) => (
            <li key={r.id}>
              <Link href={`/request/${r.id}`} className="flex items-center gap-3 p-4 hover:bg-brand-soft">
                <span className="min-w-0 flex-1">
                  <span className="display block truncate text-xl">{r.part ? partTitle(r.part) : t("unknown.title")}</span>
                  <span className="block text-[0.9375rem] text-muted">{day(r.createdAt)}</span>
                </span>
                {r.status === "delivered" && r.resolvedAt ? (
                  <span className="shrink-0 text-right"><span className="display block text-xl">{duration(down(r))}</span><span className="text-sm text-muted">{t("history.down")}</span></span>
                ) : <Tag tone={r.status === "open" || r.status === "accepted" ? "brand" : "plain"}>{t(`status.${r.status}`)}</Tag>}
                <ChevronRight className="shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function MachinePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const breakdown = useBreakdown();
  const { data: m, isError, refetch } = useQuery({ queryKey: ["machine", id], queryFn: () => api.getMachine(id) });
  if (isError) return <Page title={t("machines.title")} back><LoadError retry={() => void refetch()} /></Page>;
  if (!m) return <Page title={t("machines.title")} back><Skeleton className="h-72" /></Page>;

  const open = (p: Part) => {
    if (breakdown) setBreakdown({ ...breakdown, machineId: m.id });
    router.push(`/results/${p.id}`);
  };
  const edit = <LinkButton href={`/machines/${m.id}/edit`} variant="outline"><Pencil className="size-5" aria-hidden />{t("machines.edit")}</LinkButton>;
  return (
    <Page title={m.name} intro={`${m.model} · ${m.location}`} back action={edit}>
      <section>
        <h2 className="display mb-3 text-2xl">{t("machines.which")}</h2>
        {!m.parts.length ? <p className="rounded-card bg-surface p-5 text-muted">{t("machines.noParts")}</p> : (
          <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">
            {m.parts.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => open(p)} className="flex w-full items-center justify-between gap-3 p-3 pr-4 hover:bg-brand-soft">
                  <PartLine part={p} /><ChevronRight className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <MachineHistory machineId={m.id} />
    </Page>
  );
}
