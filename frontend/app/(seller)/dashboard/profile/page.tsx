"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, ExternalLink, Send } from "lucide-react";
import { useState } from "react";
import { ShopForm } from "@/components/profile-forms";
import { Account } from "@/components/session";
import { Page } from "@/components/shell";
import { Button, buttonClass, LoadError, Skeleton, Tag, toast } from "@/components/ui";
import { api, USE_MOCKS } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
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
      <Telegram connected={saved.telegramConnected} />
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="display text-2xl">{t("profile.details")}</h2>
        {saved.verified ? <Tag tone="ok"><BadgeCheck className="size-4" aria-hidden />{t("trust.verified")}</Tag> : <Tag tone="warn">{t("trust.unverified")}</Tag>}
      </div>
      <ShopForm saved={saved} submit={t("ui.save")} busy={save.isPending} onSave={(s) => save.mutate({ ...saved, ...s })} />
    </>
  );
}

/** A4: a one-time link opens the bot; tapping Start there links the chat. The page checks every 3 seconds until it has. */
function Telegram({ connected }: { connected: boolean }) {
  const client = useQueryClient();
  const [link, setLink] = useState<string | null>(null);
  const waiting = link !== null && !connected;
  useSeller(waiting ? 3000 : false);
  const connect = useMutation({
    mutationFn: api.connectTelegram,
    onSuccess: ({ url }) => {
      if (!url) return void client.invalidateQueries({ queryKey: ["seller"] }); // the demo connects at once
      setLink(url);
      window.open(url, "_blank", "noopener"); // a phone may block this; the Open Telegram button is there for that
    },
    onError: (e) => toast(e instanceof ApiError && e.code === "TELEGRAM_OFF" ? t("telegram.notSetUp") : t("ui.error"), "stop"),
  });
  const disconnect = useMutation({
    mutationFn: api.disconnectTelegram,
    onSuccess: () => {
      setLink(null);
      void client.invalidateQueries({ queryKey: ["seller"] });
      toast(t("telegram.disconnected"));
    },
    onError: () => toast(t("ui.error"), "stop"),
  });
  return (
    <section className="on-panel flex flex-col gap-4 rounded-card bg-panel p-5 text-white">
      <div className="flex items-center gap-3"><Send aria-hidden /><h2 className="display text-2xl">{connected ? t("telegram.on") : t("telegram.off")}</h2></div>
      <p className="text-panel-muted">{connected ? t("telegram.stockTip") : t("telegram.why")}</p>
      {waiting ? (
        <>
          <a href={link} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "outline" })}>
            <ExternalLink className="size-5" aria-hidden />{t("telegram.open")}
          </a>
          <p role="status" className="text-[0.9375rem] text-panel-muted">{t("telegram.steps")}</p>
        </>
      ) : (
        <Button variant={connected ? "panel" : "outline"} busy={connect.isPending || disconnect.isPending} onClick={() => (connected ? disconnect.mutate() : connect.mutate())}>
          {connected ? t("telegram.disconnect") : t("telegram.connect")}
        </Button>
      )}
      {USE_MOCKS && <p className="text-[0.9375rem] text-panel-muted">{t("telegram.demo")}</p>}
    </section>
  );
}
