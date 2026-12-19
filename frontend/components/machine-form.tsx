"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { partTitle } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Machine, MachineInput, Part } from "@/lib/types";
import { nameError } from "@/lib/validate";
import { PartLine, PartSearch } from "./part";
import { Button, Field, toast } from "./ui";

const MAX_PARTS = 50;

/** Adding a machine (no `saved`) or changing one (F1). The parts list is what the engineer sees first when it stops. */
export function MachineForm({ saved }: { saved?: Machine }) {
  const router = useRouter();
  const queries = useQueryClient();
  const [f, setF] = useState({ name: saved?.name ?? "", model: saved?.model ?? "", location: saved?.location ?? "" });
  const [parts, setParts] = useState<Part[]>(saved?.parts ?? []);
  const [adding, setAdding] = useState(!saved?.parts.length);
  const [removing, setRemoving] = useState(false);
  const [tried, setTried] = useState(false);
  const errors = { name: nameError(f.name), model: nameError(f.model), location: nameError(f.location) };

  const done = async (text: string, to: string, deleted = false) => {
    // A deleted machine is dropped, not asked for again: the server would answer 404.
    if (deleted) queries.removeQueries({ queryKey: ["machine", saved?.id] });
    await Promise.all([queries.invalidateQueries({ queryKey: ["machines"] }), !deleted && queries.invalidateQueries({ queryKey: ["machine"] })]);
    toast(text);
    router.replace(to);
  };
  const onError = () => toast(t("ui.error"), "stop");
  const save = useMutation({
    mutationFn: async (input: MachineInput) => (saved ? (await api.updateMachine(saved.id, input), saved.id) : (await api.createMachine(input)).id),
    onSuccess: (id) => done(t("machines.saved"), `/machines/${id}`),
    onError,
  });
  const remove = useMutation({ mutationFn: () => api.deleteMachine(saved!.id), onSuccess: () => done(t("machines.deleted"), "/machines", true), onError });

  if (removing && saved) {
    return (
      <div className="flex flex-col gap-5 rounded-card bg-surface p-5">
        <p className="text-lg">{t("machines.deleteAsk", { name: saved.name })}</p>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => setRemoving(false)}>{t("machines.keep")}</Button>
          <Button variant="stop" busy={remove.isPending} onClick={() => remove.mutate()}>{t("machines.delete")}</Button>
        </div>
      </div>
    );
  }

  const input = (key: keyof typeof f, hint?: string) => (
    <Field label={t(`machines.${key}`)} hint={hint} error={tried ? errors[key] : undefined}>
      <input className="field" value={f[key]} maxLength={80} onChange={(e) => setF({ ...f, [key]: e.target.value })} aria-invalid={tried && !!errors[key]} />
    </Field>
  );
  const pick = (p: Part) => {
    if (!parts.some((x) => x.id === p.id)) setParts([...parts, p].slice(0, MAX_PARTS));
    setAdding(false);
  };
  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (Object.values(errors).some(Boolean)) return;
        save.mutate({ name: f.name.trim(), model: f.model.trim(), location: f.location.trim(), partIds: parts.map((p) => p.id) });
      }}
    >
      {input("name")}
      <div className="grid gap-5 sm:grid-cols-2">{input("model")}{input("location", t("machines.locationHint"))}</div>
      <section aria-labelledby="machine-parts" className="flex flex-col gap-3">
        <div>
          <h2 id="machine-parts" className="display text-2xl">{t("machines.partsTitle")}</h2>
          <p className="text-muted">{t("machines.partsHint")}</p>
        </div>
        {parts.length > 0 && (
          <ol className="divide-y divide-line overflow-hidden rounded-card bg-surface">
            {parts.map((p) => (
              <li key={p.id} className="flex items-center gap-2 p-3 pr-2">
                <span className="min-w-0 flex-1"><PartLine part={p} /></span>
                <button type="button" onClick={() => setParts(parts.filter((x) => x.id !== p.id))} aria-label={t("machines.removePart", { part: partTitle(p) })} className="grid size-12 shrink-0 place-items-center rounded-control text-muted hover:bg-stop-soft hover:text-stop">
                  <X aria-hidden />
                </button>
              </li>
            ))}
          </ol>
        )}
        {adding ? (
          <div className="rounded-card bg-surface p-4"><PartSearch onPick={pick} /></div>
        ) : parts.length < MAX_PARTS && (
          <Button variant="outline" className="self-start" onClick={() => setAdding(true)}><Plus className="size-5" aria-hidden />{t("machines.addPart")}</Button>
        )}
      </section>
      <Button type="submit" big full busy={save.isPending}>{saved ? t("ui.save") : t("machines.create")}</Button>
      {saved && <Button variant="danger" onClick={() => setRemoving(true)}>{t("machines.delete")}</Button>}
    </form>
  );
}
