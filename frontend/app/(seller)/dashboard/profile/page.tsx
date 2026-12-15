"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Send } from "lucide-react";
import { useState } from "react";
import { insideIndia, LocationPicker } from "@/components/location-picker";
import { Page } from "@/components/shell";
import { Button, Choice, Field, LoadError, Skeleton, Tag, toast } from "@/components/ui";
import { api, USE_MOCKS } from "@/lib/api";
import { useSeller } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { SellerProfile, SellerType } from "@/lib/types";
import { nameError, phoneError } from "@/lib/validate";

const TYPES: SellerType[] = ["dealer", "repair_shop", "factory"];

export default function ProfilePage() {
  const { data, isError, refetch } = useSeller();
  return (
    <Page title={t("profile.title")}>
      {isError ? <LoadError retry={() => void refetch()} /> : data ? <ProfileForm saved={data} /> : <Skeleton className="h-96" />}
    </Page>
  );
}

function ProfileForm({ saved }: { saved: SellerProfile }) {
  const client = useQueryClient();
  const [s, setS] = useState(saved);
  const [tried, setTried] = useState(false);
  const errors = {
    name: nameError(s.name),
    area: nameError(s.area),
    address: nameError(s.address),
    phone: s.phone === saved.phone ? undefined : phoneError(s.phone),
  };
  const save = useMutation({
    mutationFn: api.saveSeller,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["seller"] });
      toast(t("settings.saved"));
    },
    onError: () => toast(t("ui.error"), "stop"),
  });
  const input = (key: keyof typeof errors) => (
    <Field label={key === "name" ? t("profile.name") : t(`settings.${key}`)} error={tried ? errors[key] : undefined}>
      <input className="field" value={s[key]} onChange={(e) => setS({ ...s, [key]: e.target.value })} inputMode={key === "phone" ? "tel" : undefined} aria-invalid={tried && !!errors[key]} />
    </Field>
  );
  return (
    <>
      <section className="on-panel flex flex-col gap-4 rounded-card bg-panel p-5 text-white">
        <div className="flex items-center gap-3"><Send aria-hidden /><h2 className="display text-2xl">{saved.telegramConnected ? t("telegram.on") : t("telegram.off")}</h2></div>
        <p className="text-panel-muted">{t("telegram.why")}</p>
        {/* TODO(Member B): the real flow opens a one-time bot link (A4). The mock only flips the flag. */}
        <Button variant={saved.telegramConnected ? "panel" : "urgent"} busy={save.isPending} disabled={!USE_MOCKS} onClick={() => save.mutate({ ...saved, telegramConnected: !saved.telegramConnected })}>
          {saved.telegramConnected ? t("telegram.disconnect") : t("telegram.connect")}
        </Button>
        {USE_MOCKS && <p className="text-[0.9375rem] text-panel-muted">{t("telegram.demo")}</p>}
      </section>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!Object.values(errors).some(Boolean) && insideIndia(s)) save.mutate({ ...s, telegramConnected: saved.telegramConnected });
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="display text-2xl">{t("profile.details")}</h2>
          {saved.verified ? <Tag tone="ok"><BadgeCheck className="size-4" aria-hidden />{t("trust.verified")}</Tag> : <Tag tone="warn">{t("trust.unverified")}</Tag>}
        </div>
        <Choice label={t("profile.type")} value={s.type} onChange={(type) => setS({ ...s, type })} options={TYPES.map((v) => ({ value: v, label: t(`type.${v}`) }))} />
        <div className="grid gap-5 sm:grid-cols-2">{input("name")}{input("area")}</div>
        {input("address")}
        {input("phone")}
        <LocationPicker value={{ lat: s.lat, lng: s.lng }} onChange={(p) => setS({ ...s, ...p })} />
        <Button type="submit" big full busy={save.isPending}>{t("ui.save")}</Button>
      </form>
    </>
  );
}
