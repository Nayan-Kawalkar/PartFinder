"use client";
import { ChevronRight, Plus, Printer } from "lucide-react";
import Link from "next/link";
import { Page } from "@/components/shell";
import { LinkButton, LoadError, Skeleton } from "@/components/ui";
import { useMachines } from "@/lib/hooks";
import { t } from "@/lib/i18n";

export default function MachinesPage() {
  const { data, isError, refetch } = useMachines();
  const print = <LinkButton href="/admin/machines" variant="outline"><Printer className="size-5" aria-hidden />{t("machines.print")}</LinkButton>;
  const add = (big?: boolean) => <LinkButton href="/machines/new" variant={big ? "primary" : "outline"} className="self-start"><Plus className="size-5" aria-hidden />{t("machines.add")}</LinkButton>;
  return (
    <Page title={t("machines.title")} intro={t("machines.intro")} action={!!data?.length && print}>
      {isError ? <LoadError retry={() => void refetch()} /> : !data ? <Skeleton className="h-60" /> : !data.length ? (
        <div className="flex flex-col gap-4 rounded-card bg-surface p-6"><p className="text-muted">{t("machines.empty")}</p>{add(true)}</div>
      ) : (
        <>
          <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">
            {data.map((m) => (
              <li key={m.id}>
                <Link href={`/machines/${m.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-brand-soft">
                  <span>
                    <span className="display block text-xl">{m.name}</span>
                    <span className="text-[0.9375rem] text-muted">{m.model} · {m.location} · {t("machines.parts", { n: m.parts.length })}</span>
                  </span>
                  <ChevronRight className="shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          {add()}
        </>
      )}
    </Page>
  );
}
