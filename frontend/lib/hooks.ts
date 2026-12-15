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

// Mocks push changes to every open tab. Against the real API we poll until Supabase Realtime is wired in.
// When wiring it: subscribe to INSERT *and* UPDATE on `responses`, because a seller's answer updates an existing row.
const live = USE_MOCKS ? false : 2000;

export const useSession = () => useQuery({ queryKey: ["session"], queryFn: api.getSession });
export const useFactory = () => useQuery({ queryKey: ["factory"], queryFn: api.getFactory });
export const useSeller = () => useQuery({ queryKey: ["seller"], queryFn: api.getSeller });
export const useMachines = () => useQuery({ queryKey: ["machines"], queryFn: api.listMachines });
export const useRequests = () => useQuery({ queryKey: ["requests"], queryFn: api.listRequests, refetchInterval: live });
export const useRequestLive = (id: string) => useQuery({ queryKey: ["request", id], queryFn: () => api.getRequest(id), refetchInterval: live });
export const useIncoming = () => useQuery({ queryKey: ["incoming"], queryFn: api.listIncoming, refetchInterval: live });
