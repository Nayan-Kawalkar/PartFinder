"use client";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WifiOff } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { USE_MOCKS } from "@/lib/api";
import { useOnline } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { SignedOutError } from "@/lib/session";
import { subscribe, tick } from "@/mocks/db";
import { Toasts } from "./ui";

function makeClient() {
  // A login can end while the app is open. Any 401 then leads back to /login through the SignedIn guard.
  const onError = (e: Error) => { if (e instanceof SignedOutError) client.setQueryData(["session"], null); };
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: { queries: { retry: (count, e) => count < 1 && !(e instanceof SignedOutError), staleTime: 5000, networkMode: USE_MOCKS ? "always" : "online" }, mutations: { networkMode: "always" } },
  });
  return client;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(makeClient);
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
