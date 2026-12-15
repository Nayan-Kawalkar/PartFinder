"use client";
import { useSyncExternalStore } from "react";

/** A stopped machine that has no request yet. Kept on the device so the meter survives a reload. */
export interface Breakdown { startedAt: string; machineId: string | null }

const KEY = "pf-breakdown";
const listeners = new Set<() => void>();
const read = () => localStorage.getItem(KEY);

export function setBreakdown(b: Breakdown | null) {
  if (b) localStorage.setItem(KEY, JSON.stringify(b));
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}
export const getBreakdown = (): Breakdown | null => JSON.parse(read() ?? "null");

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => { listeners.delete(cb); window.removeEventListener("storage", cb); };
}

export function useBreakdown(): Breakdown | null {
  return JSON.parse(useSyncExternalStore(subscribe, read, () => null) ?? "null");
}
