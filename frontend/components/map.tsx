"use client";
import dynamic from "next/dynamic";
import type { ShortageArea } from "@/lib/types";
import { Skeleton } from "./ui";

export interface Point { lat: number; lng: number }
export interface MapPin extends Point { id: string; name: string; label: string; tone: "ok" | "warn" | "idle"; factory: boolean }
export interface MapProps { center: Point; radiusM: number; pins: MapPin[]; activeId?: string | null; onSelect?: (id: string) => void; searching?: boolean }
export interface ShortageProps { areas: ShortageArea[]; activeArea?: string | null; onSelect?: (area: string) => void }
/** `value` is null until the person has chosen a place. */
export interface PickerProps { value: Point | null; onChange: (p: Point) => void }

// Leaflet needs `window`, so both maps load in the browser only.
const loading = () => <Skeleton className="h-full rounded-none" />;
export const SellerMap = dynamic(() => import("./map-inner").then((m) => m.SellerMapInner), { ssr: false, loading });
export const ShortageMap = dynamic(() => import("./map-inner").then((m) => m.ShortageMapInner), { ssr: false, loading });
export const LocationMap = dynamic(() => import("./map-inner").then((m) => m.PickerInner), { ssr: false, loading });
