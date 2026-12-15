"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { insideIndia, LocationPicker } from "@/components/location-picker";
import { Page } from "@/components/shell";
import { Button, Field, LoadError, Skeleton, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { useFactory } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Factory } from "@/lib/types";
import { costError, hoursError, nameError, phoneError } from "@/lib/validate";

export default function SettingsPage() {
  const { data, isError, refetch } = useFactory();
  return (
    <Page title={t("settings.title")}>
      {isError ? <LoadError retry={() => void refetch()} /> : data ? <FactoryForm saved={data} /> : <Skeleton className="h-96" />}
    </Page>
  );
}

function FactoryForm({ saved }: { saved: Factory }) {
  const client = useQueryClient();
  const [f, setF] = useState({ ...saved, cost: String(saved.downtimeCostPerHour), wait: String(saved.typicalWaitHours) });
  const [tried, setTried] = useState(false);
  const errors = {
    name: nameError(f.name),
    area: nameError(f.area),
    address: nameError(f.address),
    contactName: nameError(f.contactName),
    phone: f.phone === saved.phone ? undefined : phoneError(f.phone),
    cost: costError(f.cost),
    wait: hoursError(f.wait),
  };
  const save = useMutation({
    mutationFn: () => {
      const { cost, wait, ...rest } = f;
      return api.saveFactory({ ...rest, downtimeCostPerHour: Number(cost), typicalWaitHours: Number(wait) });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["factory"] });
      toast(t("settings.saved"));
    },
    onError: () => toast(t("ui.error"), "stop"),
  });
  const input = (key: keyof typeof errors, hint?: string) => (
    <Field label={t(`settings.${key}`)} hint={hint} error={tried ? errors[key] : undefined}>
      <input
        className="field"
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: e.target.value })}
        inputMode={key === "cost" || key === "wait" ? "numeric" : key === "phone" ? "tel" : undefined}
        aria-invalid={tried && !!errors[key]}
      />
    </Field>
  );
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!Object.values(errors).some(Boolean) && insideIndia(f)) save.mutate();
      }}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        {input("cost", t("settings.costHint"))}
        {input("wait", t("settings.waitHint"))}
        {input("name")}
        {input("area")}
      </div>
      {input("address", t("settings.addressHint"))}
      <div className="grid gap-5 sm:grid-cols-2">
        {input("contactName")}
        {input("phone")}
      </div>
      <LocationPicker value={{ lat: f.lat, lng: f.lng }} onChange={(p) => setF({ ...f, ...p })} />
      <Button type="submit" big full busy={save.isPending}>{t("ui.save")}</Button>
    </form>
  );
}
