"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowRight, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { Entry } from "@/components/entry";
import { Button, toast } from "@/components/ui";
import { api, USE_MOCKS } from "@/lib/api";
import { setBreakdown } from "@/lib/breakdown";
import { t } from "@/lib/i18n";
import { resetDemo } from "@/mocks/db";

const SIDES = [
  { href: "/", title: "demo.engineer", hint: "demo.engineerHint", look: "bg-urgent text-ink hover:bg-urgent-hover" },
  { href: "/dashboard", title: "demo.seller", hint: "demo.sellerHint", look: "bg-white text-ink hover:bg-paper" },
] as const;

export function DemoEntry() {
  const router = useRouter();
  const client = useQueryClient();
  const enter = useMutation({
    mutationFn: (href: string) => api.signInDemo().then(() => href),
    onSuccess: (href) => {
      client.clear(); // nothing of an earlier login may show
      router.push(href);
    },
    onError: () => toast(t("demo.failed"), "stop"),
  });
  return (
    <Entry intro={t("demo.intro")}>
      <div className="flex flex-col gap-3">
        {SIDES.map((s) => (
          <button key={s.href} type="button" disabled={enter.isPending || enter.isSuccess} onClick={() => enter.mutate(s.href)} className={clsx("flex items-center justify-between gap-4 rounded-card p-5 text-left transition-colors disabled:opacity-60", s.look)}>
            <span><span className="display block text-2xl">{t(s.title)}</span><span>{t(s.hint)}</span></span>
            <ArrowRight className="shrink-0" aria-hidden />
          </button>
        ))}
      </div>
      <p className="text-panel-muted">{t(USE_MOCKS ? "demo.tabs" : "demo.phones")}</p>
      {USE_MOCKS && (
        <Button variant="panel" className="self-start" onClick={() => { setBreakdown(null); resetDemo(); toast(t("demo.resetDone")); }}>
          <RotateCcw className="size-5" aria-hidden />{t("demo.reset")}
        </Button>
      )}
    </Entry>
  );
}
