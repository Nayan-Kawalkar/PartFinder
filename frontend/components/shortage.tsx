"use client";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { useState } from "react";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";
import type { Category } from "@/lib/types";
import { ShortageMap } from "./map";
import { Choice, LoadError, Skeleton } from "./ui";

export const CATEGORIES: Category[] = ["ball_bearing", "v_belt", "contactor", "mcb", "proximity_sensor", "oil_seal"];
const DAYS = [7, 30, 90];

/** Where parts were asked for, by area and part type (G1). Counts only, never which factory asked. */
export function ShortagePanel() {
  const [days, setDays] = useState(30);
  const [category, setCategory] = useState<Category | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const { data, isError, refetch, isFetching } = useQuery({ queryKey: ["shortage", days, category], queryFn: () => api.getShortageMap({ days, category }), placeholderData: (old) => old });
  return (
    <section aria-labelledby="shortage" className="flex flex-col gap-4">
      <div>
        <h2 id="shortage" className="display text-2xl">{t("shortage.title")}</h2>
        <p className="text-muted">{t("shortage.intro")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Choice label={t("shortage.period")} value={days} onChange={setDays} options={DAYS.map((d) => ({ value: d, label: t("shortage.days", { n: d }) }))} />
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">{t("shortage.type")}</span>
          <select className="field" value={category ?? ""} onChange={(e) => setCategory((e.target.value || null) as Category | null)}>
            <option value="">{t("shortage.allTypes")}</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t(`category.${c}`)}</option>)}
          </select>
        </label>
      </div>
      {isError ? <LoadError retry={() => void refetch()} /> : !data ? <Skeleton className="h-96" /> : (
        <div className={clsx("flex flex-col gap-4 transition-opacity", isFetching && "opacity-60")}>
          <div className="h-80 overflow-hidden rounded-card lg:h-96"><ShortageMap areas={data} activeArea={active} onSelect={setActive} /></div>
          {!data.length ? <p className="text-muted">{t("shortage.none")}</p> : (
            <ol className="divide-y divide-line overflow-hidden rounded-card bg-surface">
              {data.map((a) => (
                <li key={a.area}>
                  <button type="button" onClick={() => setActive(a.area)} aria-pressed={a.area === active} className={clsx("flex w-full items-start gap-3 p-4 text-left hover:bg-brand-soft", a.area === active && "bg-brand-soft")}>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{a.area}</span>
                      <span className="block text-[0.9375rem] text-muted">{a.categories.slice(0, 3).map((c) => `${t(`category.${c.category}`)} ${c.requests}`).join(" · ")}</span>
                    </span>
                    <span className="shrink-0 text-right"><span className="display block text-2xl">{a.requests}</span><span className="text-sm text-muted">{t("shortage.requests")}</span></span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
