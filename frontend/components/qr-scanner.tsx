"use client";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import type { Machine } from "@/lib/types";
import { toast } from "./ui";

/** Accepts only our own machine stickers, so a stray QR code can't send anyone to another site. */
const machineId = (text: string) => text.match(/\/machines\/([\w-]+)\/?$/)?.[1];

export function QrScanner({ machines }: { machines: Machine[] }) {
  const router = useRouter();
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let stop = () => {};
    void import("html5-qrcode").then(async ({ Html5Qrcode }) => {
      if (cancelled) return;
      const scanner = new Html5Qrcode("qr-view");
      let handled = "";
      const started = scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (text) => {
        if (text === handled) return;
        handled = text;
        const id = machineId(text);
        if (id) router.push(`/machines/${id}`);
        else toast(t("qr.wrong"), "stop");
      }, undefined);
      stop = () => void started.then(() => scanner.stop()).then(() => scanner.clear()).catch(() => {});
      if (cancelled) stop();
      await started.catch(() => !cancelled && setBlocked(true));
    });
    return () => { cancelled = true; stop(); };
  }, [router]);

  return (
    <div className="flex flex-col gap-5">
      {blocked ? <p role="alert" className="rounded-card bg-warn-soft p-4 font-semibold text-warn">{t("qr.blocked")}</p> : (
        <>
          <div id="qr-view" className="min-h-64 overflow-hidden rounded-card bg-panel" />
          <p className="text-muted">{t("qr.tip")}</p>
        </>
      )}
      {machines.length > 0 && <section>
        <h2 className="display mb-2 text-2xl">{t("qr.pick")}</h2>
        <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">
          {machines.map((m) => (
            <li key={m.id}>
              <Link href={`/machines/${m.id}`} className="flex min-h-16 items-center justify-between gap-3 px-4 py-2 hover:bg-brand-soft">
                <span><span className="block font-semibold">{m.name}</span><span className="text-[0.9375rem] text-muted">{m.location}</span></span><ChevronRight className="text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>}
    </div>
  );
}
