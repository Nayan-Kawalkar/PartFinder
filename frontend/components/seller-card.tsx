"use client";
import clsx from "clsx";
import { BadgeCheck, Factory, MessageCircle, Phone, Star, Store, Wrench } from "lucide-react";
import { ago, isStale, km, rupees, telLink, whatsappLink } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Part, SellerStock, SellerType } from "@/lib/types";
import { buttonClass, Tag } from "./ui";

const ICONS = { dealer: Store, repair_shop: Wrench, factory: Factory };
export function SellerTypeTag({ type }: { type: SellerType }) {
  const Icon = ICONS[type];
  return <Tag tone={type === "factory" ? "brand" : "plain"}><Icon className="size-4" aria-hidden />{t(`type.${type}`)}</Tag>;
}

export function ContactButtons({ phone, part, area }: { phone: string; part: Part | null; area: string }) {
  const text = part ? t("whatsapp.text", { pn: part.partNumber, name: part.name, area }) : t("whatsapp.unknown", { area });
  return (
    <div className="grid grid-cols-2 gap-2">
      <a href={telLink(phone)} className={buttonClass({ variant: "outline" })}><Phone className="size-5" aria-hidden />{t("contact.call")}</a>
      <a href={whatsappLink(phone, text)} target="_blank" rel="noreferrer" className={buttonClass({ variant: "outline" })}><MessageCircle className="size-5" aria-hidden />WhatsApp</a>
    </div>
  );
}

export function SellerCard({ seller: s, part, area, active, onSelect }: { seller: SellerStock; part: Part; area: string; active: boolean; onSelect: () => void }) {
  return (
    <li data-seller={s.sellerId} className={clsx("scroll-my-4 rounded-card border-2 bg-surface transition-colors", active ? "border-brand" : "border-transparent")}>
      <button type="button" onClick={onSelect} aria-pressed={active} className="flex w-full flex-col gap-2.5 rounded-card p-4 pb-3 text-left">
        <span className="flex w-full items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-lg font-semibold leading-snug">{s.name}</span>
            <span className="text-muted">{km(s.distanceM)} · {s.area}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className="display block text-[1.75rem]">{s.price === null ? t("price.call") : rupees(s.price)}</span>
            <span className="text-sm text-muted">{s.price === null ? t("price.swap") : t("price.gst")}</span>
          </span>
        </span>
        <span className="flex flex-wrap gap-1.5">
          <SellerTypeTag type={s.type} />
          <Tag tone={s.condition === "new" ? "plain" : "warn"}>{t(`condition.${s.condition}`)}</Tag>
          <Tag tone="ok">{t("stock.qty", { n: s.qty })}</Tag>
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.9375rem]">
          <span className={clsx("inline-flex items-center gap-1 font-semibold", s.verified ? "text-ok" : "text-warn")}>{s.verified && <BadgeCheck className="size-[1.125rem]" aria-hidden />}{s.verified ? t("trust.verified") : t("trust.unverified")}</span>
          {s.rating != null && <span className="inline-flex items-center gap-1"><Star className="size-4 fill-current text-urgent" aria-hidden />{t("trust.rating", { n: s.rating.toFixed(1) })}</span>}
          <span>{t("trust.orders", { n: s.completedOrders })}</span>
          {s.avgResponseMinutes !== null && <span>{t("trust.replies", { n: s.avgResponseMinutes })}</span>}
        </span>
        <span className={clsx("text-[0.9375rem]", isStale(s.updatedAt) ? "font-semibold text-warn" : "text-muted")}>{isStale(s.updatedAt) ? t("stock.stale", { ago: ago(s.updatedAt) }) : t("stock.updated", { ago: ago(s.updatedAt) })}</span>
      </button>
      <div className="flex flex-col gap-2 px-4 pb-4">{s.callOnly && <p className="text-[0.9375rem] text-muted">{t("seller.callOnly")}</p>}<ContactButtons phone={s.phone} part={part} area={area} /></div>
    </li>
  );
}
