"use client";
import clsx from "clsx";
import { useNow } from "@/lib/hooks";
import { clock, moneyLost, rupees } from "@/lib/format";
import { t } from "@/lib/i18n";

export type Lamp = "stop" | "wait" | "run";
const LAMPS: { id: Lamp; on: string }[] = [
  { id: "stop", on: "bg-[#ff5247] shadow-[0_0_18px_#ff5247]" },
  { id: "wait", on: "bg-[#ffb224] shadow-[0_0_18px_#ffb224]" },
  { id: "run", on: "bg-[#3ddc7a] shadow-[0_0_18px_#3ddc7a]" },
];

/** Andon light tower, as mounted on production machines. Always shown next to a text status. */
export function Andon({ lit, tall }: { lit: Lamp; tall?: boolean }) {
  return (
    <span aria-hidden className={clsx("flex shrink-0 flex-col bg-black/40", tall ? "w-6 gap-1 self-stretch rounded-[6px] p-1" : "w-4 gap-0.5 rounded-[4px] p-0.5")}>
      {LAMPS.map((l) => (
        <span key={l.id} className={clsx("rounded-[2px]", tall ? "flex-1" : "h-3.5", l.id === lit ? l.on : "bg-white/12", l.id === lit && lit === "stop" && "animate-[lamp_1.4s_ease-in-out_infinite]")} />
      ))}
    </span>
  );
}

export function DowntimeMeter({ startedAt, endAt, perHour, size = "lg" }: { startedAt: string; endAt?: string | null; perHour: number; size?: "sm" | "lg" }) {
  const now = useNow(!endAt);
  const ms = Math.max(0, (endAt ? Date.parse(endAt) : now) - Date.parse(startedAt));
  const lost = rupees(moneyLost(ms, perHour));
  if (size === "sm") {
    return (
      <span className="display inline-flex gap-2 text-xl tabular-nums" role="timer">
        {clock(ms)} <span className="opacity-80">{t("meter.lost", { amount: lost })}</span>
      </span>
    );
  }
  return (
    <div role="timer" aria-label={t("meter.label")}>
      <p className="display flex text-[clamp(3.75rem,19vw,6.5rem)] leading-[0.95]">
        {clock(ms).split("").map((c, i) => <span key={i} className={clsx("text-center", c === ":" ? "w-[0.28em] opacity-50" : "w-[0.5em]")}>{c}</span>)}
      </p>
      <p className="mt-2 text-xl font-semibold text-[#ffb4ad]">{t("meter.lost", { amount: lost })}</p>
    </div>
  );
}
