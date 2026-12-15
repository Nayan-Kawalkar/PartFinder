"use client";
import clsx from "clsx";
import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Bearing } from "@/components/bearing";
import { Button, toast } from "@/components/ui";
import { setBreakdown } from "@/lib/breakdown";
import { t } from "@/lib/i18n";
import { resetDemo } from "@/mocks/db";

const SIDES = [
  { href: "/", title: "demo.engineer", hint: "demo.engineerHint", look: "bg-urgent text-ink hover:bg-urgent-hover" },
  { href: "/dashboard", title: "demo.seller", hint: "demo.sellerHint", look: "bg-white text-ink hover:bg-paper" },
] as const;

export function DemoEntry() {
  return (
    <main className="on-panel relative isolate flex min-h-dvh flex-col justify-center overflow-hidden bg-panel px-5 py-10 text-white lg:px-20">
      <Bearing running className="absolute -right-28 -top-24 -z-10 size-96 lg:-right-20 lg:top-1/2 lg:size-[46rem] lg:-translate-y-1/2" />
      <div className="mt-52 flex max-w-xl flex-col gap-8 lg:mt-0">
        <div>
          <h1 className="display text-6xl lg:text-8xl">PartFinder</h1>
          <p className="mt-3 max-w-md text-xl text-panel-muted">{t("demo.intro")}</p>
        </div>
        <div className="flex flex-col gap-3">
          {SIDES.map((s) => (
            <Link key={s.href} href={s.href} className={clsx("flex items-center justify-between gap-4 rounded-card p-5 transition-colors", s.look)}>
              <span><span className="display block text-2xl">{t(s.title)}</span><span>{t(s.hint)}</span></span>
              <ArrowRight className="shrink-0" aria-hidden />
            </Link>
          ))}
        </div>
        <p className="text-panel-muted">{t("demo.tabs")}</p>
        <Button variant="panel" className="self-start" onClick={() => { setBreakdown(null); resetDemo(); toast(t("demo.resetDone")); }}>
          <RotateCcw className="size-5" aria-hidden />{t("demo.reset")}
        </Button>
      </div>
    </main>
  );
}
