"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Send } from "lucide-react";
import { ShopForm } from "@/components/profile-forms";
import { Account } from "@/components/session";
import { Page } from "@/components/shell";
import { Button, LoadError, Skeleton, Tag, toast } from "@/components/ui";
import { api, USE_MOCKS } from "@/lib/api";
import { useSeller } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { SellerProfile } from "@/lib/types";

export default function ProfilePage() {
  const { data, isError, refetch } = useSeller();
  return (
    <Page title={t("profile.title")}>
      {isError ? <LoadError retry={() => void refetch()} /> : data ? <Profile saved={data} /> : <Skeleton className="h-96" />}
      <Account side="seller" />
    </Page>
  );
}

function Profile({ saved }: { saved: SellerProfile }) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: api.saveSeller,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["seller"] });
      toast(t("settings.saved"));
    },
    onError: () => toast(t("ui.error"), "stop"),
  });
  return (
    <>
      <section className="on-panel flex flex-col gap-4 rounded-card bg-panel p-5 text-white">
        <div className="flex items-center gap-3"><Send aria-hidden /><h2 className="display text-2xl">{saved.telegramConnected ? t("telegram.on") : t("telegram.off")}</h2></div>
        <p className="text-panel-muted">{t("telegram.why")}</p>
        {/* TODO(Member B): the real flow opens a one-time bot link (A4). The mock only flips the flag. */}
        <Button variant={saved.telegramConnected ? "panel" : "outline"} busy={save.isPending} disabled={!USE_MOCKS} onClick={() => save.mutate({ ...saved, telegramConnected: !saved.telegramConnected })}>
          {saved.telegramConnected ? t("telegram.disconnect") : t("telegram.connect")}
        </Button>
        {USE_MOCKS && <p className="text-[0.9375rem] text-panel-muted">{t("telegram.demo")}</p>}
      </section>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="display text-2xl">{t("profile.details")}</h2>
        {saved.verified ? <Tag tone="ok"><BadgeCheck className="size-4" aria-hidden />{t("trust.verified")}</Tag> : <Tag tone="warn">{t("trust.unverified")}</Tag>}
      </div>
      <ShopForm saved={saved} submit={t("ui.save")} busy={save.isPending} onSave={(s) => save.mutate({ ...saved, ...s })} />
    </>
  );
}
