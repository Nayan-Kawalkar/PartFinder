"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WifiOff } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { USE_MOCKS } from "@/lib/api";
import { useOnline } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { subscribe, tick } from "@/mocks/db";
import { Toasts } from "./ui";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 5000, networkMode: USE_MOCKS ? "always" : "online" }, mutations: { networkMode: "always" } } }));
  const online = useOnline();
  useEffect(() => {
    if (!USE_MOCKS) return;
    const stop = subscribe(() => void client.invalidateQueries());
    const id = setInterval(tick, 1000);
    return () => { stop(); clearInterval(id); };
  }, [client]);
  return (
    <QueryClientProvider client={client}>
      {!online && (
        <p role="status" className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-warn px-4 py-2 font-semibold text-white">
          <WifiOff className="size-5" aria-hidden /> {t("ui.offline")}
        </p>
      )}
      {children}
      <Toasts />
    </QueryClientProvider>
  );
}
