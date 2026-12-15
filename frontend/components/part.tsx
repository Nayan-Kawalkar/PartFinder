"use client";
import clsx from "clsx";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useDeferredValue, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { partTitle, specLabel, specValue } from "@/lib/format";
import { t, type MessageKey } from "@/lib/i18n";
import type { Part } from "@/lib/types";
import { PartDrawing } from "./part-drawing";

type Identity = Omit<Part, "id">;

/** The part shown the way it is stamped on equipment: a ruled rating plate. */
export function RatingPlate({ part, media, children }: { part: Identity; media?: ReactNode; children?: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-card border-2 border-ink bg-surface">
      <div className="flex items-stretch">
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-4">
          <p className="text-muted">{part.name}</p>
          <h2 className="display text-[2rem] [overflow-wrap:anywhere]">{part.partNumber}</h2>
          <p className="text-lg font-semibold">{part.brand}</p>
        </div>
        <div className="grid w-[42%] max-w-56 shrink-0 place-items-center overflow-hidden border-l-2 border-ink text-brand">
          {media ?? <PartDrawing category={part.category} specs={part.specs} className="w-full p-2" />}
        </div>
      </div>
      <dl className="grid grid-cols-2 border-t-2 border-ink sm:grid-cols-3">
        {Object.entries(part.specs).map(([k, v]) => (
          <div key={k} className="-mb-px -mr-px border-b border-r border-line px-4 py-2">
            <dt className="text-sm text-muted">{specLabel(k)}</dt>
            <dd className="display text-xl">{specValue(k, v)}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}

export function Confidence({ value }: { value: number }) {
  const level = value >= 0.85 ? "high" : value >= 0.7 ? "mid" : "low";
  const color = { high: "bg-ok", mid: "bg-[#d97706]", low: "bg-stop" }[level];
  const text = { high: "text-ok", mid: "text-warn", low: "text-stop" }[level];
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className={clsx("font-semibold", text)}>{t(`confidence.${level}` as MessageKey)}</span>
        <span className="display text-xl">{Math.round(value * 100)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#dbe1eb]" role="meter" aria-label={t("confidence.label")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
        <div className={clsx("h-full rounded-full", color)} style={{ width: `${value * 100}%` }} />
      </div>
    </div>
  );
}

export function PartLine({ part }: { part: Identity }) {
  return (
    <span className="flex min-w-0 items-center gap-3 text-left">
      <PartDrawing category={part.category} specs={part.specs} className="w-16 shrink-0 text-brand [&_.dims]:hidden [&_text]:hidden" />
      <span className="min-w-0">
        <span className="display block text-xl [overflow-wrap:anywhere]">{partTitle(part)}</span>
        <span className="block text-[0.9375rem] text-muted">{part.name}</span>
      </span>
    </span>
  );
}

export function PartSearch({ onPick, autoFocus }: { onPick: (p: Part) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const query = useDeferredValue(q.trim());
  const ready = query.length >= 3;
  const { data, isFetching, isError } = useQuery({ queryKey: ["autocomplete", query], queryFn: () => api.autocomplete(query), enabled: ready });
  return (
    <div className="flex flex-col gap-2">
      <label className="relative block">
        <span className="mb-1.5 block font-semibold">{t("search.label")}</span>
        <Search className="pointer-events-none absolute bottom-4 left-3.5 size-6 text-muted" aria-hidden />
        <input className="field display min-h-14 pl-12 text-2xl" value={q} onChange={(e) => setQ(e.target.value)} placeholder="6205-2RS" maxLength={40} autoFocus={autoFocus} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
      </label>
      <div aria-live="polite">
        {!ready && <p className="text-muted">{t("search.hint")}</p>}
        {ready && isError && <p className="text-stop">{t("ui.loadError")}</p>}
        {ready && !isFetching && data?.length === 0 && <p className="font-semibold">{t("search.none", { q: query })}</p>}
        {ready && !!data?.length && (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {data.map((p) => (
              <li key={p.id}><button type="button" onClick={() => onPick(p)} className="w-full px-3 py-2 hover:bg-brand-soft"><PartLine part={p} /></button></li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
