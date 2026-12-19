"use client";
import clsx from "clsx";
import { ArrowLeft, ArrowLeftRight, Boxes, Cog, Factory, History, House, Inbox, LogOut, PackageOpen, Store, TrendingUp, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { USE_MOCKS } from "@/lib/api";
import { t, type MessageKey } from "@/lib/i18n";
import type { Side } from "@/lib/session";
import { Bearing } from "./bearing";
import { useSignOut } from "./session";

type Item = { href: string; key: MessageKey; icon: LucideIcon };
const NAV: Record<Side, Item[]> = {
  factory: [
    { href: "/", key: "nav.home", icon: House }, { href: "/machines", key: "nav.machines", icon: Cog }, { href: "/spares", key: "nav.spares", icon: PackageOpen },
    { href: "/history", key: "nav.history", icon: History }, { href: "/settings", key: "nav.factory", icon: Factory },
  ],
  seller: [
    { href: "/dashboard", key: "nav.requests", icon: Inbox }, { href: "/dashboard/inventory", key: "nav.stock", icon: Boxes }, { href: "/dashboard/demand", key: "nav.demand", icon: TrendingUp },
    { href: "/dashboard/profile", key: "nav.shop", icon: Store },
  ],
};
/** Focused steps hide the tab bar on phones, so the main action owns the bottom of the screen. */
const FOCUSED = /^\/(scan|confirm|results|request)(\/|$)|\/import$/;

const FOOT = "flex min-h-12 items-center gap-3 rounded-control px-3 font-semibold hover:bg-panel-2 hover:text-white";

export function Shell({ side, children }: { side: Side; children: ReactNode }) {
  const signOut = useSignOut();
  const path = usePathname();
  const items = NAV[side];
  const current = [...items].sort((a, b) => b.href.length - a.href.length).find((i) => (i.href === "/" ? path === "/" : path === i.href || path.startsWith(`${i.href}/`)))?.href;
  const focused = FOCUSED.test(path);
  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:p-3">{t("nav.skip")}</a>
      <aside className="no-print on-panel sticky top-0 hidden h-dvh flex-col gap-8 bg-panel p-4 text-white lg:flex">
        <Link href={side === "factory" ? "/" : "/dashboard"} className="display flex items-center gap-2.5 rounded-control p-2 text-2xl"><Bearing running={false} className="size-9" />PartFinder</Link>
        <nav aria-label={t("nav.main")} className="flex flex-col gap-1">
          {items.map(({ href, key, icon: Icon }) => (
            <Link key={href} href={href} aria-current={current === href ? "page" : undefined} className={clsx("flex min-h-12 items-center gap-3 rounded-control px-3 font-semibold transition-colors", current === href ? "bg-white text-ink" : "text-panel-muted hover:bg-panel-2 hover:text-white")}>
              <Icon className="size-5" aria-hidden />{t(key)}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 text-[0.9375rem] text-panel-muted">
          {USE_MOCKS && <p className="px-3">{t("demo.badge")}</p>}
          {USE_MOCKS && <Link href="/demo" className={FOOT}><ArrowLeftRight className="size-5" aria-hidden />{t("demo.switch")}</Link>}
          <button type="button" disabled={signOut.isPending} onClick={() => signOut.mutate()} className={FOOT}><LogOut className="size-5" aria-hidden />{t("account.signOut")}</button>
        </div>
      </aside>
      <main id="main" className={clsx("min-w-0", !focused && "pb-24 lg:pb-0")}>
        {USE_MOCKS && !focused && (
          <Link href="/demo" className="no-print flex min-h-11 items-center justify-between gap-3 bg-[#dde3ed] px-4 text-[0.9375rem] font-semibold text-muted lg:hidden">
            {t("demo.badge")}<span className="flex items-center gap-1.5 text-ink"><ArrowLeftRight className="size-4" aria-hidden />{t("demo.switch")}</span>
          </Link>
        )}
        {children}
      </main>
      {!focused && (
        <nav aria-label={t("nav.main")} className="no-print fixed inset-x-0 bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
          {items.map(({ href, key, icon: Icon }) => (
            <Link key={href} href={href} aria-current={current === href ? "page" : undefined} className={clsx("flex min-h-16 flex-col items-center justify-center gap-0.5 border-t-3 text-sm font-semibold", current === href ? "border-brand text-brand" : "border-transparent text-muted")}>
              <Icon className="size-6" aria-hidden />{t(key)}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

/** Every page starts at the same left edge, so moving between them does not make the content jump. `center` is for pages without the sidebar. */
export function Page({ title, intro, back, action, wide, center, children }: { title: string; intro?: string; back?: boolean; action?: ReactNode; wide?: boolean; center?: boolean; children: ReactNode }) {
  return (
    <div className={clsx("mx-auto px-4 py-5 lg:px-8 lg:py-8", center ? "max-w-3xl" : "max-w-6xl")}>
      <div className={clsx("flex flex-col gap-6", !wide && "max-w-[44rem]")}>
        <header className="flex flex-wrap items-center gap-x-3 gap-y-3">
          {back && <BackButton />}
          <h1 className="display min-w-0 flex-1 text-[2rem] lg:text-4xl">{title}</h1>
          {action}
          {intro && <p className="-mt-1 w-full text-muted"><span className="block max-w-prose">{intro}</span></p>}
        </header>
        {children}
      </div>
    </div>
  );
}

export function BackButton({ panel }: { panel?: boolean }) {
  const router = useRouter();
  return (
    <button type="button" aria-label={t("nav.back")} onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))} className={clsx("no-print -ml-2 grid size-12 shrink-0 place-items-center rounded-control", panel ? "text-white hover:bg-panel-2" : "hover:bg-[#dde3ed]")}>
      <ArrowLeft aria-hidden />
    </button>
  );
}
