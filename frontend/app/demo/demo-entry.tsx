"use client";
import clsx from "clsx";
import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Entry } from "@/components/entry";
import { Button, toast } from "@/components/ui";
import { setBreakdown } from "@/lib/breakdown";
import { t } from "@/lib/i18n";
import { resetDemo, signInDemo } from "@/mocks/db";

const SIDES = [
  { href: "/", title: "demo.engineer", hint: "demo.engineerHint", look: "bg-urgent text-ink hover:bg-urgent-hover" },
  { href: "/dashboard", title: "demo.seller", hint: "demo.sellerHint", look: "bg-white text-ink hover:bg-paper" },
] as const;

export function DemoEntry() {
  return (
    <Entry intro={t("demo.intro")}>
      <div className="flex flex-col gap-3">
        {SIDES.map((s) => (
          <Link key={s.href} href={s.href} onClick={signInDemo} className={clsx("flex items-center justify-between gap-4 rounded-card p-5 transition-colors", s.look)}>
            <span><span className="display block text-2xl">{t(s.title)}</span><span>{t(s.hint)}</span></span>
            <ArrowRight className="shrink-0" aria-hidden />
          </Link>
        ))}
      </div>
      <p className="text-panel-muted">{t("demo.tabs")}</p>
      <Button variant="panel" className="self-start" onClick={() => { setBreakdown(null); resetDemo(); toast(t("demo.resetDone")); }}>
        <RotateCcw className="size-5" aria-hidden />{t("demo.reset")}
      </Button>
    </Entry>
  );
}
