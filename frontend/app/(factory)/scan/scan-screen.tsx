"use client";
import { useMutation } from "@tanstack/react-query";
import { Camera, Hash, Image as ImageIcon, QrCode, ScanSearch } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import { DowntimeMeter } from "@/components/meter";
import { PartDrawing } from "@/components/part-drawing";
import { Photo } from "@/components/photo";
import { PartSearch } from "@/components/part";
import { QrScanner } from "@/components/qr-scanner";
import { Page } from "@/components/shell";
import { Button, Choice, toast } from "@/components/ui";
import { UnknownPart } from "@/components/unknown-part";
import { api, USE_MOCKS } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { setBreakdown, useBreakdown } from "@/lib/breakdown";
import { useFactory, useMachines } from "@/lib/hooks";
import { t, type MessageKey } from "@/lib/i18n";
import { compressPhoto } from "@/lib/photo";
import type { Category, SampleId, Specs } from "@/lib/types";
import { SAMPLE_PHOTOS } from "@/mocks/photos";

export type ScanTab = "photo" | "number" | "qr";
const SAMPLES: { id: Exclude<SampleId, "blurry">; category: Category; specs: Specs }[] = [
  { id: "bearing", category: "ball_bearing", specs: { inner_dia_mm: 25, outer_dia_mm: 52 } },
  { id: "belt", category: "v_belt", specs: { section: "B", length_mm: 1321 } },
  { id: "contactor", category: "contactor", specs: { rated_current_a: 25, coil_voltage: "24VDC" } },
];

/** What went wrong, by the API's error code. */
const PROBLEMS: Record<string, MessageKey> = { AI_BUSY: "scan.aiError", AI_LIMIT: "scan.aiLimit", AI_NOT_SET_UP: "scan.aiOff", BAD_IMAGE: "scan.badPhoto", IMAGE_TOO_LARGE: "scan.badPhoto", TOO_FAST: "scan.tooFast" };
const problem = (e: unknown) => t((e instanceof ApiError && PROBLEMS[e.code ?? ""]) || "scan.aiFailed");

export function ScanScreen({ initialTab }: { initialTab: ScanTab }) {
  const router = useRouter();
  const breakdown = useBreakdown();
  const factory = useFactory();
  const machines = useMachines();
  const [tab, setTab] = useState(initialTab);

  return (
    <Page title={t("scan.title")} back>
      {breakdown && factory.data && (
        <div className="flex flex-col gap-4 rounded-card bg-panel p-4 text-white sm:flex-row sm:items-center sm:justify-between">
          <DowntimeMeter size="sm" startedAt={breakdown.startedAt} perHour={factory.data.downtimeCostPerHour} />
          <label className="flex items-center gap-3">
            <span className="shrink-0 font-semibold">{t("scan.machine")}</span>
            <select className="field" value={breakdown.machineId ?? ""} onChange={(e) => setBreakdown({ ...breakdown, machineId: e.target.value || null })}>
              <option value="">{t("scan.machineNone")}</option>
              {machines.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        </div>
      )}
      <Choice hideLabel label={t("scan.how")} value={tab} onChange={setTab} options={[
        { value: "photo", label: <><Camera className="size-5" aria-hidden />{t("scan.photo")}</> },
        { value: "number", label: <><Hash className="size-5" aria-hidden />{t("scan.number")}</> },
        { value: "qr", label: <><QrCode className="size-5" aria-hidden />{t("scan.qr")}</> },
      ]} />
      {tab === "photo" && <PhotoTab onNumber={() => setTab("number")} />}
      {tab === "number" && <div className="flex flex-col gap-6"><PartSearch autoFocus onPick={(p) => router.push(`/results/${p.id}`)} /><UnknownPart /></div>}
      {tab === "qr" && <QrScanner machines={machines.data ?? []} />}
    </Page>
  );
}

function PhotoTab({ onNumber }: { onNumber: () => void }) {
  const router = useRouter();
  const [photo, setPhoto] = useState<string | null>(null);
  const identify = useMutation({ mutationFn: api.identify, onSuccess: (r) => router.push(`/confirm/${r.identifyId}`) });
  const trySample = (sample: SampleId) => identify.mutate({ photoUrl: SAMPLE_PHOTOS[sample] ?? null, sample });
  const preview = (identify.isPending && identify.variables.photoUrl) || photo;
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try { setPhoto(await compressPhoto(file)); } catch { toast(t("scan.badPhoto"), "stop"); }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="relative grid aspect-4/3 max-h-[38dvh] w-full place-items-center overflow-hidden rounded-card bg-panel text-white">
        {preview ? <Photo src={preview} alt={t("scan.photoAlt")} className="size-full object-contain" /> : (
          <div className="flex max-w-xs flex-col items-center gap-3 p-6 text-center">
            <ScanSearch className="size-14 text-panel-muted" strokeWidth={1.25} aria-hidden />
            <p className="text-lg font-semibold">{t("scan.tip")}</p>
          </div>
        )}
        {["left-4 top-4 border-l-3 border-t-3", "right-4 top-4 border-r-3 border-t-3", "bottom-4 left-4 border-b-3 border-l-3", "bottom-4 right-4 border-b-3 border-r-3"].map((c) => <span key={c} aria-hidden className={`absolute size-8 border-urgent ${c}`} />)}
        {identify.isPending && (
          <div className="absolute inset-0 grid place-items-center bg-panel/70">
            <span aria-hidden className="absolute inset-x-4 h-0.5 animate-[scan_1.6s_ease-in-out_infinite] bg-urgent shadow-[0_0_16px_2px_var(--color-urgent)]" />
            <p role="status" className="display rounded-control bg-panel px-4 py-2 text-2xl">{t("scan.reading")}</p>
          </div>
        )}
      </div>

      {identify.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-stop-soft p-4">
          <p className="font-semibold text-stop">{problem(identify.error)}</p>
          <Button variant="outline" onClick={onNumber}>{t("scan.typeInstead")}</Button>
        </div>
      )}

      {photo && <Button big variant="urgent" busy={identify.isPending} onClick={() => identify.mutate({ photoUrl: photo })}>{t("scan.identify")}</Button>}
      <div className="grid grid-cols-2 gap-3">
        {([["scan.camera", Camera, true], ["scan.gallery", ImageIcon, false]] as const).map(([key, Icon, camera]) => (
          <label key={key} className={`flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-control px-3 text-lg font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand ${camera && !photo ? "bg-urgent hover:bg-urgent-hover" : "border border-[#9aa6bb] bg-surface hover:bg-paper"}`}>
            <Icon className="size-6" aria-hidden />{t(key)}
            <input type="file" accept="image/*" capture={camera ? "environment" : undefined} className="sr-only" onChange={pick} disabled={identify.isPending} />
          </label>
        ))}
      </div>

      {USE_MOCKS && (
        <section className="flex flex-col gap-3">
          <p className="text-muted">{t("scan.samples")}</p>
          <div className="grid grid-cols-3 gap-2">
            {SAMPLES.map((s) => (
              <button key={s.id} type="button" disabled={identify.isPending} onClick={() => trySample(s.id)} className="flex flex-col items-center gap-1 rounded-card bg-surface p-2 pb-3 font-semibold text-brand hover:bg-brand-soft disabled:opacity-50">
                <Photo src={SAMPLE_PHOTOS[s.id]} alt="" className="aspect-[210/142] w-full rounded-control object-cover sm:max-h-28" fallback={<PartDrawing category={s.category} specs={s.specs} className="w-full sm:max-h-28" />} />{t(`sample.${s.id}`)}
              </button>
            ))}
          </div>
          <Button variant="ghost" className="-ml-4 -mt-2 self-start" disabled={identify.isPending} onClick={() => trySample("blurry")}>{t("sample.blurry")}</Button>
        </section>
      )}
    </div>
  );
}
