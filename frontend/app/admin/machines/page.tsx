"use client";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import QRCode from "qrcode";
import { BackButton } from "@/components/shell";
import { Button, LoadError, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";

async function stickers() {
  const origin = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
  const machines = await api.listMachines();
  return Promise.all(machines.map(async (m) => ({ ...m, qr: await QRCode.toString(`${origin}/machines/${m.id}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) })));
}

/** A4 sheet, six stickers to a page (F2). */
export default function QrSheetPage() {
  const { data, isError, refetch } = useQuery({ queryKey: ["qr-sheet"], queryFn: stickers });
  return (
    <main className="mx-auto max-w-4xl p-4 print:max-w-none print:p-0">
      <header className="no-print mb-6 flex flex-wrap items-center gap-3">
        <BackButton />
        <h1 className="display min-w-0 flex-1 text-3xl">{t("qr.sheet")}</h1>
        <Button className="w-full sm:w-auto" onClick={() => window.print()}><Printer className="size-5" aria-hidden />{t("machines.print")}</Button>
      </header>
      {isError ? <LoadError retry={() => void refetch()} /> : !data ? <Skeleton className="h-96" /> : (
        <ul className="grid grid-cols-2 gap-4 print:gap-[6mm]">
          {data.map((m) => (
            <li key={m.id} className="flex break-inside-avoid flex-col items-center gap-3 rounded-card border-2 border-ink bg-white p-5 text-center print:h-[84mm] print:justify-center">
              <div className="w-full max-w-44" role="img" aria-label={t("qr.for", { name: m.name })} dangerouslySetInnerHTML={{ __html: m.qr }} />
              <div><p className="display text-xl">{m.name}</p><p className="text-sm">{t("qr.scanMe")}</p></div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
