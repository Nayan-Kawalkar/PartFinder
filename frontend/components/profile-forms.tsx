"use client";
import { useState, type FormEvent } from "react";
import { t } from "@/lib/i18n";
import type { Factory, SellerProfile, SellerType } from "@/lib/types";
import { costError, hoursError, nameError, phoneError } from "@/lib/validate";
import { insideIndia, LocationPicker } from "./location-picker";
import type { Point } from "./map";
import { Button, Choice, Field } from "./ui";

// Used twice: for first-time setup (no `saved`) and for editing the details later.
interface FormProps<Saved, Values> { saved?: Saved; submit: string; busy: boolean; onSave: (v: Values) => void }
type ShopDetails = Omit<SellerProfile, "verified" | "telegramConnected">;

const TYPES: SellerType[] = ["dealer", "repair_shop", "factory"];
// The demo phone numbers are deliberately not real, so an unchanged number is always accepted.
const phoneCheck = (value: string, saved?: string) => (value === saved ? undefined : phoneError(value));

/** On a phone the first mistake can be a screen above the button, so take the person to it. */
const showFirstError = (e: FormEvent<HTMLFormElement>) => {
  const form = e.currentTarget;
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
};

export function FactoryForm({ saved, contactName = "", submit, busy, onSave }: FormProps<Factory, Factory> & { contactName?: string }) {
  const [f, setF] = useState({
    name: saved?.name ?? "", area: saved?.area ?? "", address: saved?.address ?? "", contactName: saved?.contactName ?? contactName, phone: saved?.phone ?? "+91 ",
    cost: String(saved?.downtimeCostPerHour ?? 5000), wait: String(saved?.typicalWaitHours ?? 24),
  });
  const [place, setPlace] = useState<Point | null>(saved ? { lat: saved.lat, lng: saved.lng } : null);
  const [tried, setTried] = useState(false);
  const errors = {
    name: nameError(f.name), area: nameError(f.area), address: nameError(f.address), contactName: nameError(f.contactName),
    phone: phoneCheck(f.phone, saved?.phone), cost: costError(f.cost), wait: hoursError(f.wait),
  };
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
        if (Object.values(errors).some(Boolean)) return showFirstError(e);
        const { cost, wait, ...rest } = f;
        if (place && insideIndia(place)) onSave({ ...rest, ...place, downtimeCostPerHour: Number(cost), typicalWaitHours: Number(wait) });
      }}
    >
      {saved && <div className="grid gap-5 sm:grid-cols-2">{input("cost", t("settings.costHint"))}{input("wait", t("settings.waitHint"))}</div>}
      <div className="grid gap-5 sm:grid-cols-2">{input("name")}{input("area")}</div>
      {input("address", t("settings.addressHint"))}
      <div className="grid gap-5 sm:grid-cols-2">{input("contactName")}{input("phone")}</div>
      {!saved && input("cost", t("settings.costHint"))}
      <LocationPicker value={place} onChange={setPlace} missing={tried && !place} />
      <Button type="submit" big full busy={busy}>{submit}</Button>
    </form>
  );
}

export function ShopForm({ saved, submit, busy, onSave }: FormProps<SellerProfile, ShopDetails>) {
  const [s, setS] = useState({ name: saved?.name ?? "", type: saved?.type ?? "dealer", area: saved?.area ?? "", address: saved?.address ?? "", phone: saved?.phone ?? "+91 " });
  const [place, setPlace] = useState<Point | null>(saved ? { lat: saved.lat, lng: saved.lng } : null);
  const [tried, setTried] = useState(false);
  const errors = { name: nameError(s.name), area: nameError(s.area), address: nameError(s.address), phone: phoneCheck(s.phone, saved?.phone) };
  const input = (key: keyof typeof errors, hint?: string) => (
    <Field label={key === "name" ? t("profile.name") : t(`settings.${key}`)} hint={hint} error={tried ? errors[key] : undefined}>
      <input className="field" value={s[key]} onChange={(e) => setS({ ...s, [key]: e.target.value })} inputMode={key === "phone" ? "tel" : undefined} aria-invalid={tried && !!errors[key]} />
    </Field>
  );
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (Object.values(errors).some(Boolean)) return showFirstError(e);
        if (place && insideIndia(place)) onSave({ ...s, ...place });
      }}
    >
      <Choice label={t("profile.type")} value={s.type} onChange={(type) => setS({ ...s, type })} options={TYPES.map((v) => ({ value: v, label: t(`type.${v}`) }))} />
      <div className="grid gap-5 sm:grid-cols-2">{input("name")}{input("area")}</div>
      {input("address")}
      {input("phone", t("profile.phoneHint"))}
      <LocationPicker value={place} onChange={setPlace} missing={tried && !place} />
      <Button type="submit" big full busy={busy}>{submit}</Button>
    </form>
  );
}
