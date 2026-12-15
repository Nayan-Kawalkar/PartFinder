"use client";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { PartLine } from "@/components/part";
import { Page } from "@/components/shell";
import { LoadError, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { setBreakdown, useBreakdown } from "@/lib/breakdown";
import { t } from "@/lib/i18n";
import type { Part } from "@/lib/types";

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
  return (
    <Page title={m.name} intro={`${m.model} · ${m.location}`} back>
      <section>
        <h2 className="display mb-3 text-2xl">{t("machines.which")}</h2>
        <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">
          {m.parts.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => open(p)} className="flex w-full items-center justify-between gap-3 p-3 pr-4 hover:bg-brand-soft">
                <PartLine part={p} /><ChevronRight className="shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
