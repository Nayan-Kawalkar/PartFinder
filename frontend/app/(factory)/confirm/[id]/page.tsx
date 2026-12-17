"use client";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Camera, Hash } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Confidence, PartLine, PartSearch, RatingPlate } from "@/components/part";
import { Photo } from "@/components/photo";
import { Page } from "@/components/shell";
import { Button, LinkButton, LoadError, Skeleton } from "@/components/ui";
import { UnknownPart } from "@/components/unknown-part";
import { api, USE_AI, USE_MOCKS } from "@/lib/api";
import { specLabel, specValue } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { IdentifyResult } from "@/lib/types";

export default function ConfirmPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, isError, refetch } = useQuery({ queryKey: ["identify", id], queryFn: () => api.getIdentify(id), staleTime: Infinity });
  const [picked, setPicked] = useState<string | null>(null);
  const [none, setNone] = useState(false);

  if (isError) return <Page title={t("confirm.title")} back><LoadError retry={() => void refetch()} /></Page>;
  if (!data) return <Page title={t("confirm.title")} back><Skeleton className="h-80" /></Page>;

  if (data.imageQuality !== "good") {
    return (
      <Page title={t("quality.title")} back>
        <p className="text-lg">{t(`quality.${data.imageQuality}`)}</p>
        <LinkButton href="/scan" variant="urgent" big><Camera aria-hidden />{t("confirm.retake")}</LinkButton>
        <LinkButton href="/scan?tab=number" variant="outline" big>{t("scan.typeInstead")}</LinkButton>
      </Page>
    );
  }

  if (!data.best.partId) return <NotListed result={data} />;

  const sure = data.best.confidence >= 0.7; // BR-7
  const options = [data.best, ...data.alternatives];
  const selected = picked ?? (sure ? data.best.partId : null);
  const shown = options.find((o) => o.partId === selected);

  return (
    <Page title={sure ? t("confirm.title") : t("confirm.unsure")} intro={sure ? undefined : t("confirm.unsureHint")} back>
      {none ? (
        <>
          <PartSearch autoFocus onPick={(p) => router.push(`/results/${p.id}`)} />
          <UnknownPart photoUrl={data.photoUrl} />
          <Button variant="ghost" className="-ml-4 self-start" onClick={() => setNone(false)}>{t("confirm.backToMatches")}</Button>
        </>
      ) : (
        <>
          {shown && (
            <RatingPlate part={shown} photo={data.photoUrl}>
              <div className="border-t-2 border-ink p-4"><Confidence value={shown.confidence} /></div>
            </RatingPlate>
          )}
          <fieldset>
            <legend className="display mb-3 text-2xl">{sure ? t("confirm.others") : t("confirm.choose")}</legend>
            <div className="flex flex-col gap-2">
              {options.map((o) => (
                <label key={o.partId ?? o.partNumber} className={clsx("flex cursor-pointer items-center gap-3 rounded-card border-2 bg-surface p-3 has-focus-visible:outline-3 has-focus-visible:outline-brand", o.partId === selected ? "border-brand" : "border-transparent hover:border-line")}>
                  <input type="radio" name="part" className="size-6 shrink-0 accent-brand" checked={o.partId === selected} onChange={() => setPicked(o.partId)} />
                  <span className="min-w-0 flex-1"><PartLine part={o} /></span>
                  <span className="display text-xl">{Math.round(o.confidence * 100)}%</span>
                </label>
              ))}
            </div>
            <Button variant="ghost" className="-ml-4 mt-2" onClick={() => setNone(true)}>{t("confirm.none")}</Button>
          </fieldset>
          {USE_MOCKS && !(USE_AI && data.photoUrl) && <p className="text-[0.9375rem] text-muted">{t("demo.ai")}</p>}
          <div className="sticky bottom-0 -mx-4 flex gap-3 border-t border-line bg-paper p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:mx-0 sm:px-0">
            <LinkButton href="/scan" variant="outline" big className="px-4" aria-label={t("confirm.retake")}><Camera aria-hidden /></LinkButton>
            <Button variant="urgent" big full disabled={!selected} onClick={() => router.push(`/results/${selected}`)}>{t("confirm.go")}</Button>
          </div>
        </>
      )}
    </Page>
  );
}

/** The photo is fine, but the part is not in the catalogue, or its number can't be read. Nothing is selected for the engineer. */
function NotListed({ result: { best, photoUrl } }: { result: IdentifyResult }) {
  const number = [best.brand, best.partNumber].filter(Boolean).join(" ");
  const specs = Object.entries(best.specs).map(([k, v]) => `${specLabel(k)} ${specValue(k, v)}`);
  const ask = <UnknownPart main={!!best.partNumber} ask={t("notListed.ask")} photoUrl={photoUrl} description={[number, best.name, ...specs].filter(Boolean).join(", ").slice(0, 300)} />;
  const retake = <LinkButton href="/scan" variant={best.partNumber ? "outline" : "urgent"} big><Camera aria-hidden />{t("confirm.retake")}</LinkButton>;
  return (
    <Page title={t(best.partNumber ? "notListed.title" : "notListed.noNumber")} intro={t(best.partNumber ? "notListed.hint" : "notListed.noNumberHint")} back>
      <section className="flex items-center gap-4 rounded-card bg-surface p-4">
        <Photo src={photoUrl} alt={t("scan.photoAlt")} className="size-28 shrink-0 rounded-control object-cover" />
        <div className="min-w-0">
          <p className="text-muted">{best.name}</p>
          {number && <p className="display text-2xl [overflow-wrap:anywhere]">{number}</p>}
          {specs.length > 0 && <ul className="mt-1 flex flex-wrap gap-x-4 text-[0.9375rem] text-muted">{specs.map((s) => <li key={s} className="whitespace-nowrap">{s}</li>)}</ul>}
        </div>
      </section>
      <div className="flex flex-col gap-3">
        {best.partNumber && ask}
        {retake}
        <LinkButton href="/scan?tab=number" variant="outline" big><Hash aria-hidden />{t("scan.typeInstead")}</LinkButton>
      </div>
      {!best.partNumber && ask}
    </Page>
  );
}
