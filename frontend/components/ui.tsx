"use client";
import clsx from "clsx";
import Link from "next/link";
import { useEffect, useId, useRef, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { CircleAlert, CircleCheck, LoaderCircle, X } from "lucide-react";
import { t } from "@/lib/i18n";

const VARIANTS = {
  urgent: "bg-urgent text-ink hover:bg-urgent-hover",
  primary: "bg-brand text-white hover:bg-[#274aa8]",
  ok: "bg-ok text-white hover:bg-[#126b34]",
  outline: "border border-[#9aa6bb] bg-surface text-ink hover:bg-paper",
  ghost: "text-brand hover:bg-brand-soft",
  stop: "bg-stop text-white hover:bg-[#a91717]",
  danger: "text-stop hover:bg-stop-soft",
  panel: "bg-panel-2 text-white hover:bg-[#2a3c64]",
};
interface Look { variant?: keyof typeof VARIANTS; big?: boolean; full?: boolean }
export const buttonClass = ({ variant = "primary", big, full }: Look = {}) =>
  clsx(
    "inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
    big ? "min-h-14 px-6 text-lg" : "min-h-12 px-4",
    full && "w-full",
    VARIANTS[variant],
  );

export function Button({ variant, big, full, busy, className, children, disabled, ...props }: ComponentProps<"button"> & Look & { busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={disabled || busy} aria-busy={busy} className={clsx(buttonClass({ variant, big, full }), className)}>
      {busy && <LoaderCircle className="size-5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
export function LinkButton({ variant, big, full, className, ...props }: ComponentProps<typeof Link> & Look) {
  return <Link {...props} className={clsx(buttonClass({ variant, big, full }), className)} />;
}

const TAGS = {
  ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", stop: "bg-stop-soft text-stop", brand: "bg-brand-soft text-brand", plain: "bg-paper text-muted",
};
export function Tag({ tone = "plain", children }: { tone?: keyof typeof TAGS; children: ReactNode }) {
  return <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded-[5px] px-2 py-0.5 text-sm font-semibold", TAGS[tone])}>{children}</span>;
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} className="sheet" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      {open && (
        <div className="flex flex-col gap-5 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-start justify-between gap-4">
            <h2 id={id} className="display text-2xl">{title}</h2>
            <button type="button" onClick={onClose} aria-label={t("ui.close")} className="-m-2 grid size-12 shrink-0 place-items-center rounded-control hover:bg-paper"><X aria-hidden /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-semibold">{label}</span>
      {children}
      {error ? <span className="text-[0.9375rem] font-medium text-stop">{error}</span> : hint && <span className="text-[0.9375rem] text-muted">{hint}</span>}
    </label>
  );
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-[0.9375rem] text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className="relative h-8 w-14 shrink-0 rounded-full bg-[#76839c] transition-colors after:absolute after:left-1 after:top-1 after:size-6 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-ok peer-checked:after:translate-x-6 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand" />
    </label>
  );
}

/** One-of-many choice, built on radio inputs so the keyboard works as expected. */
export function Choice<T extends string | number>({ label, value, options, onChange, hideLabel }: {
  label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; hideLabel?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 font-semibold"}>{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-control bg-[#dde3ed] p-1">
        {options.map((o) => (
          <label key={o.value} className="relative flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-2 text-center font-semibold leading-tight text-muted transition-colors has-checked:bg-surface has-checked:text-ink has-focus-visible:outline-3 has-focus-visible:outline-brand">
            <input type="radio" name={name} className="absolute opacity-0" checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={clsx("animate-pulse rounded-card bg-[#dbe1eb]", className)} />;

export function LoadError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-card bg-surface p-5">
      <p className="font-semibold">{t("ui.loadError")}</p>
      <Button variant="outline" onClick={retry}>{t("ui.retry")}</Button>
    </div>
  );
}

// Toasts
interface Toast { id: number; text: string; tone: "ok" | "stop" }
let toasts: Toast[] = [];
const subs = new Set<() => void>();
const emit = (next: Toast[]) => { toasts = next; subs.forEach((s) => s()); };
export function toast(text: string, tone: Toast["tone"] = "ok") {
  const id = Date.now() + Math.random();
  emit([...toasts.slice(-2), { id, text, tone }]);
  setTimeout(() => emit(toasts.filter((x) => x.id !== id)), 5000);
}
const NONE: Toast[] = [];
export function Toasts() {
  const list = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => toasts, () => NONE);
  return (
    <div role="status" aria-live="polite" className="no-print pointer-events-none fixed inset-x-4 top-4 z-50 flex flex-col items-center gap-2">
      {list.map((x) => (
        <div key={x.id} className={clsx("flex max-w-md animate-rise items-center gap-3 rounded-control px-4 py-3 font-semibold text-white shadow-lg", x.tone === "ok" ? "bg-ok" : "bg-stop")}>
          {x.tone === "ok" ? <CircleCheck className="shrink-0" aria-hidden /> : <CircleAlert className="shrink-0" aria-hidden />}
          {x.text}
        </div>
      ))}
    </div>
  );
}
