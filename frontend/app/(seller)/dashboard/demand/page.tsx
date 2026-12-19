"use client";
import { Page } from "@/components/shell";
import { ShortagePanel } from "@/components/shortage";
import { t } from "@/lib/i18n";

/** The same map for shops: what to keep in stock (G1). */
export default function DemandPage() {
  return <Page title={t("demand.title")} intro={t("demand.intro")} wide><ShortagePanel /></Page>;
}
