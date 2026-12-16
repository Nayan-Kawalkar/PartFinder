"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { FileSpreadsheet, Pencil, Plus, Search } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { ago, isStale, partTitle, rupees } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Condition, InventoryItem, Part, StockInput, StockScope } from "@/lib/types";
import { priceError, qtyError } from "@/lib/validate";
import { PartLine, PartSearch } from "./part";
import { Page } from "./shell";
import { Button, Choice, Field, LinkButton, LoadError, Sheet, Skeleton, Switch, Tag, toast } from "./ui";

/** Stock list shared by the seller dashboard and the factory's own spares (Epics E and H). */
export function StockManager({ scope, importHref }: { scope: StockScope; importHref: string }) {
  const { data, isError, refetch } = useQuery({ queryKey: ["inventory", scope], queryFn: () => api.listInventory(scope) });
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<InventoryItem | "new" | null>(null);
  const factory = scope === "factory";
  const needle = filter.trim().toLowerCase();
  const items = data?.filter((i) => (i.part ? `${partTitle(i.part)} ${i.part.name}` : (i.freeText ?? "")).toLowerCase().includes(needle));

  return (
    <Page wide title={factory ? t("spares.title") : t("stock.title")} intro={factory ? t("spares.intro") : undefined}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">{t("stock.filter")}</span>
          <Search className="pointer-events-none absolute left-3.5 top-3.5 size-5 text-muted" aria-hidden />
          <input className="field pl-11" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("stock.filter")} />
        </label>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <LinkButton href={importHref} variant="outline"><FileSpreadsheet className="size-5" aria-hidden />{t("stock.import")}</LinkButton>
          <Button onClick={() => setEditing("new")}><Plus className="size-5" aria-hidden />{t("stock.add")}</Button>
        </div>
      </div>
      {isError ? (
        <LoadError retry={() => void refetch()} />
      ) : !items ? (
        <Skeleton className="h-72" />
      ) : items.length === 0 ? (
        <p className="rounded-card bg-surface p-6 text-muted">{needle ? t("stock.noMatch") : t("stock.empty")}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">
          {items.map((i) => <StockRow key={i.id} item={i} factory={factory} onEdit={() => setEditing(i)} />)}
        </ul>
      )}
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? t("stock.add") : t("stock.edit")}>
        {editing && <StockForm scope={scope} item={editing === "new" ? null : editing} done={() => setEditing(null)} />}
      </Sheet>
    </Page>
  );
}

function StockRow({ item: i, factory, onEdit }: { item: InventoryItem; factory: boolean; onEdit: () => void }) {
  return (
    <li>
      <button type="button" onClick={onEdit} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 p-4 text-left hover:bg-brand-soft lg:grid-cols-[minmax(0,1fr)_20rem_7rem_1.5rem]">
        {i.part ? <PartLine part={i.part} /> : (
          <span>
            <span className="block text-lg font-semibold">{i.freeText}</span>
            <span className="text-[0.9375rem] text-muted">{t("stock.freeText")}</span>
          </span>
        )}
        <span className={clsx("order-last col-span-2 flex flex-wrap items-center gap-1.5 lg:order-none lg:col-span-1 lg:pl-0", i.part && "pl-15")}>
          <Tag tone={i.condition === "new" ? "plain" : "warn"}>{t(`condition.${i.condition}`)}</Tag>
          {factory && <Tag tone={i.availableToOthers ? "ok" : "plain"}>{i.availableToOthers ? t("spares.shared") : t("spares.private")}</Tag>}
          {factory && i.minKeep > 0 && <Tag>{t("spares.keeping", { n: i.minKeep })}</Tag>}
          <span className={isStale(i.updatedAt) ? "text-sm font-semibold text-warn" : "text-sm text-muted"}>{ago(i.updatedAt)}</span>
        </span>
        <span className="text-right">
          <span className="display block text-2xl">{i.qty}<span className="ml-1 font-sans text-sm font-normal text-muted">{t("stock.pcs")}</span></span>
          <span className={i.price === null ? "block text-[0.9375rem] text-muted" : "block font-semibold"}>{i.price === null ? t("stock.noPrice") : rupees(i.price)}</span>
        </span>
        <Pencil className="hidden size-5 text-muted lg:block" aria-hidden />
      </button>
    </li>
  );
}

const CONDITIONS: Condition[] = ["new", "used", "refurbished"];

function StockForm({ scope, item, done }: { scope: StockScope; item: InventoryItem | null; done: () => void }) {
  const client = useQueryClient();
  const factory = scope === "factory";
  const [part, setPart] = useState<Part | null>(item?.part ?? null);
  const [qty, setQty] = useState(String(item?.qty ?? 1));
  const [price, setPrice] = useState(item?.price ? String(item.price) : "");
  const [keep, setKeep] = useState(String(item?.minKeep ?? 0));
  const [condition, setCondition] = useState<Condition>(item?.condition ?? (factory ? "used" : "new")); // BR-17
  const [shared, setShared] = useState(item?.availableToOthers ?? true);
  const [tried, setTried] = useState(false);
  const [removing, setRemoving] = useState(false);
  const errors = { qty: qtyError(qty), price: priceError(price, factory), keep: qtyError(keep) };
  const finish = (text: string) => {
    void client.invalidateQueries({ queryKey: ["inventory"] });
    toast(text);
    done();
  };
  const onError = () => toast(t("ui.error"), "stop");
  const save = useMutation({
    mutationFn: () => {
      const input: StockInput = { qty: Number(qty), price: price.trim() ? Number(price) : null, condition, minKeep: Number(keep), availableToOthers: shared };
      return item ? api.updateInventory(item.id, input) : api.addInventory(scope, part!.id, input);
    },
    onSuccess: () => finish(t("stock.saved")),
    onError,
  });
  const remove = useMutation({ mutationFn: () => api.deleteInventory(item!.id), onSuccess: () => finish(t("stock.removed")), onError });

  if (!item && !part) return <PartSearch autoFocus onPick={setPart} />;
  if (removing) {
    return (
      <>
        <p>{t("stock.removeAsk", { part: part ? partTitle(part) : (item?.freeText ?? "") })}</p>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => setRemoving(false)}>{t("stock.keep")}</Button>
          <Button variant="stop" busy={remove.isPending} onClick={() => remove.mutate()}>{t("stock.remove")}</Button>
        </div>
      </>
    );
  }
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!Object.values(errors).some(Boolean)) save.mutate();
      }}
    >
      {part ? <PartLine photo part={part} /> : <p className="text-lg font-semibold">{item?.freeText}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("stock.qtyLabel")} error={tried ? errors.qty : undefined}>
          <input className="field" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={tried && !!errors.qty} />
        </Field>
        <Field label={t("stock.priceLabel")} hint={factory ? t("stock.priceBlank") : t("price.gst")} error={tried ? errors.price : undefined}>
          <input className="field" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={tried && !!errors.price} />
        </Field>
      </div>
      <Choice label={t("stock.condition")} value={condition} onChange={setCondition} options={CONDITIONS.map((c) => ({ value: c, label: t(`condition.${c}`) }))} />
      {factory && (
        <>
          <Switch label={t("spares.share")} hint={t("spares.shareHint")} checked={shared} onChange={setShared} />
          <Field label={t("spares.keep")} hint={t("spares.keepHint")} error={tried ? errors.keep : undefined}>
            <input className="field" inputMode="numeric" value={keep} onChange={(e) => setKeep(e.target.value)} aria-invalid={tried && !!errors.keep} />
          </Field>
        </>
      )}
      <Button type="submit" big full busy={save.isPending}>{t("ui.save")}</Button>
      {item && <Button variant="danger" onClick={() => setRemoving(true)}>{t("stock.remove")}</Button>}
    </form>
  );
}
