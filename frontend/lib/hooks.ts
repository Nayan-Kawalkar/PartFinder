"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, USE_MOCKS } from "./api";

export function useNow(running = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  return now;
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); };
};
export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);

// The demo data pushes changes to every open tab. The real API is asked every 2 seconds, only while the page is in front.
const live = USE_MOCKS ? false : 2000;

export const useSession = () => useQuery({ queryKey: ["session"], queryFn: api.getSession });
export const useFactory = () => useQuery({ queryKey: ["factory"], queryFn: api.getFactory });
export const useSeller = (refetchInterval: number | false = false) => useQuery({ queryKey: ["seller"], queryFn: api.getSeller, refetchInterval });
export const useMachines = () => useQuery({ queryKey: ["machines"], queryFn: api.listMachines });
export const useRequests = () => useQuery({ queryKey: ["requests"], queryFn: api.listRequests, refetchInterval: live });
export const useRequestLive = (id: string) => useQuery({ queryKey: ["request", id], queryFn: () => api.getRequest(id), refetchInterval: live });
export const useIncoming = () => useQuery({ queryKey: ["incoming"], queryFn: api.listIncoming, refetchInterval: live });
