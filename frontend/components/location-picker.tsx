"use client";
import { LocateFixed } from "lucide-react";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { LocationMap, type PickerProps, type Point } from "./map";
import { Button, toast } from "./ui";

export const insideIndia = ({ lat, lng }: Point) => lat > 6 && lat < 38 && lng > 68 && lng < 98;

export function LocationPicker({ value, onChange, missing }: PickerProps & { missing?: boolean }) {
  const [busy, setBusy] = useState(false);
  const locate = () => {
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(false); onChange({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      () => { setBusy(false); toast(t("location.denied"), "stop"); },
      { timeout: 10_000 },
    );
  };
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold">{t("location.label")}</p>
      <div className="h-64 overflow-hidden rounded-card border border-line"><LocationMap value={value} onChange={onChange} /></div>
      <p className="text-[0.9375rem] text-muted">{t("location.hint")}</p>
      <Button variant="outline" onClick={locate} busy={busy}>{!busy && <LocateFixed aria-hidden />}{t("location.use")}</Button>
      {(missing || (value && !insideIndia(value))) && <p role="alert" className="font-medium text-stop">{t(value ? "location.outside" : "location.missing")}</p>}
    </div>
  );
}
