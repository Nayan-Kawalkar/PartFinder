"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Camera, CircleAlert, CircleCheck, CircleHelp, FileSpreadsheet, Sparkles, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, USE_MOCKS } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { partTitle } from "@/lib/format";
import { t, type MessageKey } from "@/lib/i18n";
import { compressPhoto } from "@/lib/photo";
import type { ImportField, ImportPreview, ImportRow, MatchStatus, StockScope } from "@/lib/types";
import { within } from "@/lib/validate";
import { MESSY_CSV } from "@/mocks/data";
import { PartSearch } from "./part";
import { Page } from "./shell";
import { Button, Sheet, toast } from "./ui";

const FIELDS: ImportField[] = ["name", "partNumber", "brand", "qty", "price", "condition", "ignore"];
const STATUS: Record<MatchStatus, { icon: typeof CircleCheck; className: string }> = {
  matched: { icon: CircleCheck, className: "text-ok" },
  check: { icon: CircleAlert, className: "text-warn" },
  unknown: { icon: CircleHelp, className: "text-stop" },
};
const num = (s: string) => (within(s, 0, 1_000_000) ? Number(s) : null);
/** The demo data has no Excel reader. The real backend reads .xlsx as well as CSV. */
const SHEET = USE_MOCKS ? /\.csv$/i : /\.(csv|xlsx)$/i;
const PHOTO_PROBLEMS: Record<string, MessageKey> = {
  BAD_IMAGE: "import.photoUnread", NO_IMAGE: "import.photoUnread", IMAGE_TOO_LARGE: "import.photoUnread", AI_LIMIT: "import.photoLimit", TOO_FAST: "scan.tooFast",
};
const sheetProblem = (e: unknown) => t(e instanceof ApiError && e.code === "OLD_EXCEL" ? "import.oldExcel" : "import.error");
const photoProblem = (e: unknown) => t((e instanceof ApiError && PHOTO_PROBLEMS[e.code ?? ""]) || "import.photoBusy");
/** Larger than a part photo: the handwriting on a full page has to stay readable. */
const asUpload = async (photo: File) => new File([await (await fetch(await compressPhoto(photo, 2000))).blob()], photo.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });

/** Upload any sheet, fix the column mapping, review every row, then import (I1). Nothing is saved before Import. */
export function Importer({ scope, doneHref }: { scope: StockScope; doneHref: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [sheet, setSheet] = useState<ImportPreview | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [matching, setMatching] = useState<number | null>(null);
  const show = (p: ImportPreview) => {
    setSheet(p);
    setRows(p.rows);
  };
  const preview = useMutation({
    mutationFn: (input: { file: File; mapping?: ImportField[] }) => api.previewImport(input.file, scope, input.mapping),
    onSuccess: show,
    onError: (e) => toast(sheetProblem(e), "stop"),
  });
  const reading = useMutation({
    mutationFn: async (photo: File) => api.previewImportPhoto(await asUpload(photo), scope),
    onSuccess: show,
    onError: (e) => toast(photoProblem(e), "stop"),
  });
  const busy = preview.isPending || reading.isPending;
  const commit = useMutation({
    mutationFn: () => api.commitImport(scope, rows),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["inventory"] });
      toast(t("import.done", { n: rows.length }));
      router.push(doneHref);
    },
    onError: () => toast(t("ui.error"), "stop"),
  });
  const choose = (f?: File) => {
    if (!f) return;
    if (/\.xls$/i.test(f.name) && !USE_MOCKS) return toast(t("import.oldExcel"), "stop");
    if (!SHEET.test(f.name)) return toast(t(USE_MOCKS ? "import.csvOnly" : "import.sheetOnly"), "stop");
    setFile(f);
    preview.mutate({ file: f });
  };
  const edit = (i: number, change: Partial<ImportRow>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...change } : r)));

  if (!sheet) {
    return (
      <Page title={t("import.title")} intro={t("import.intro")} back>
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            choose(e.dataTransfer.files[0]);
          }}
          className="flex min-h-64 cursor-pointer flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed border-[#76839c] bg-surface p-6 text-center hover:border-brand hover:bg-brand-soft has-focus-visible:outline-3 has-focus-visible:outline-brand"
        >
          <FileSpreadsheet className={clsx("size-14 text-brand", preview.isPending && "animate-pulse")} strokeWidth={1.25} aria-hidden />
          <span role="status" className="display text-2xl">{preview.isPending ? t("import.reading") : t("import.choose")}</span>
          <span className="text-muted">{t(USE_MOCKS ? "import.formats" : "import.formatsExcel")}</span>
          <input
            type="file"
            accept={USE_MOCKS ? ".csv" : ".csv,.xlsx"}
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              choose(f);
            }}
          />
        </label>
        <label className="flex cursor-pointer items-center gap-4 rounded-card bg-surface p-4 hover:bg-brand-soft has-focus-visible:outline-3 has-focus-visible:outline-brand">
          <Camera className={clsx("size-10 shrink-0 text-brand", reading.isPending && "animate-pulse")} strokeWidth={1.5} aria-hidden />
          <span className="min-w-0 flex-1">
            <span role="status" className="block text-lg font-semibold">{reading.isPending ? t("import.photoReading") : t("import.photo")}</span>
            <span className="block text-[0.9375rem] text-muted">{t("import.photoHint")}</span>
          </span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) {
                setFile(f);
                reading.mutate(f);
              }
            }}
          />
        </label>
        {USE_MOCKS && (
          <Button variant="outline" className="self-start" disabled={busy} onClick={() => choose(new File([MESSY_CSV], "stock-register.csv", { type: "text/csv" }))}>
            {t("import.sample")}
          </Button>
        )}
      </Page>
    );
  }

  return (
    <Page wide title={t("import.review")} intro={t("import.reviewIntro", { file: file?.name ?? "" })} back>
      {sheet.source === "photo" && <p className="flex items-start gap-2 rounded-card bg-brand-soft p-4"><Sparkles className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />{t(USE_MOCKS ? "import.photoDemo" : "import.photoCheck")}</p>}
      {sheet.source !== "photo" && (
      <section aria-labelledby="columns">
        <h2 id="columns" className="display mb-3 text-2xl">{t("import.columns")}</h2>
        {sheet.aiColumns && <p className="-mt-1 mb-3 flex items-start gap-2 text-muted"><Sparkles className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />{t("import.aiColumns")}</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sheet.headers.map((h, i) => (
            <label key={i} className="flex items-center gap-3 rounded-card bg-surface p-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{h || t("import.noHeader")}</span>
                <span className="block truncate text-sm text-muted">{sheet.samples[i]}</span>
              </span>
              <select
                className="field w-36 shrink-0 px-2"
                value={sheet.mapping[i]}
                disabled={preview.isPending}
                onChange={(e) => {
                  const mapping = sheet.mapping.map((m, n) => (n === i ? (e.target.value as ImportField) : m));
                  if (file) preview.mutate({ file, mapping });
                }}
              >
                {FIELDS.map((f) => <option key={f} value={f}>{t(`import.field.${f}`)}</option>)}
              </select>
            </label>
          ))}
        </div>
      </section>
      )}

      <section aria-labelledby="rows" className={clsx("transition-opacity", preview.isPending && "opacity-50")}>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <h2 id="rows" className="display text-2xl">{t("import.rows", { n: rows.length })}</h2>
          <p className="flex flex-wrap gap-x-4 font-semibold">
            {(["matched", "check", "unknown"] as const).map((s) => (
              <span key={s} className={STATUS[s].className}>{rows.filter((r) => r.status === s).length} {t(`match.${s}`)}</span>
            ))}
          </p>
        </div>
        <ul className="flex flex-col gap-2">
          {rows.map((r, i) => {
            const { icon: Icon, className } = STATUS[r.status];
            return (
              <li key={i} className="relative grid gap-3 rounded-card bg-surface p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_15rem_3rem] lg:items-center">
                <p className="min-w-0 pr-12 lg:pr-0">
                  <span className="block text-sm text-muted">{t(sheet.source === "photo" ? "import.yourPage" : "import.yourSheet")}</span>
                  <span className="[overflow-wrap:anywhere]">{r.raw}</span>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Icon className={clsx("size-6 shrink-0", className)} aria-hidden />
                  <span className="min-w-24 flex-1">
                    <span className="block font-semibold">{r.part ? partTitle(r.part) : t("import.asText")}</span>
                    <span className={clsx("text-sm font-semibold", className)}>{t(`match.${r.status}`)}</span>
                  </span>
                  {r.status === "check" && <Button variant="outline" className="px-3" onClick={() => edit(i, { status: "matched" })}>{t("import.correct")}</Button>}
                  <Button variant="ghost" className="px-3" onClick={() => setMatching(i)}>{t("import.change")}</Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-sm text-muted">
                    {t("stock.qtyLabel")}
                    <input className={clsx("field mt-0.5 text-base", r.qty === null && "border-2 border-warn")} inputMode="numeric" value={r.qty ?? ""} placeholder={t("import.missing")} onChange={(e) => edit(i, { qty: num(e.target.value) })} />
                  </label>
                  <label className="text-sm text-muted">
                    {t("stock.priceLabel")}
                    <input className="field mt-0.5 text-base" inputMode="numeric" value={r.price ?? ""} placeholder={t("price.call")} onChange={(e) => edit(i, { price: num(e.target.value) || null })} />
                  </label>
                </div>
                <button type="button" aria-label={t("import.skip", { row: r.raw })} onClick={() => setRows(rows.filter((_, n) => n !== i))} className="absolute right-2 top-2 grid size-12 place-items-center rounded-control text-stop lg:static hover:bg-stop-soft">
                  <Trash2 className="size-5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t border-line bg-paper p-4 sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:px-0">
        <p className="text-[0.9375rem] text-muted">{rows.some((r) => r.qty === null) ? t("import.noQty") : t("import.nothingYet")}</p>
        <Button big busy={commit.isPending} disabled={!rows.length || preview.isPending} onClick={() => commit.mutate()}>
          <Upload className="size-5" aria-hidden />{t("import.go", { n: rows.length })}
        </Button>
      </div>

      <Sheet open={matching !== null} onClose={() => setMatching(null)} title={t("import.pick")}>
        {matching !== null && (
          <>
            <p className="text-muted">{rows[matching]?.raw}</p>
            <PartSearch
              autoFocus
              onPick={(part) => {
                edit(matching, { part, status: "matched" });
                setMatching(null);
              }}
            />
            <Button
              variant="outline"
              onClick={() => {
                edit(matching, { part: null, status: "unknown" });
                setMatching(null);
              }}
            >
              {t("import.keepText")}
            </Button>
          </>
        )}
      </Sheet>
    </Page>
  );
}
