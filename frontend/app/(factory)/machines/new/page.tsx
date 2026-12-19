"use client";
import { MachineForm } from "@/components/machine-form";
import { Page } from "@/components/shell";
import { t } from "@/lib/i18n";

export default function NewMachinePage() {
  return <Page title={t("machines.new")} back><MachineForm /></Page>;
}
