"use client";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui";
import { api } from "./api";
import { getBreakdown, setBreakdown } from "./breakdown";
import { t } from "./i18n";
import type { CreateRequestInput } from "./types";

/** Sends an urgent request, attaching the running breakdown, then opens its live page. */
export function useSendRequest() {
  const router = useRouter();
  return useMutation({
    mutationFn: (input: Omit<CreateRequestInput, "breakdownStartedAt"> & { breakdownStartedAt?: string }) => {
      const b = getBreakdown();
      return api.createRequest({ machineId: b?.machineId ?? null, breakdownStartedAt: b?.startedAt ?? new Date().toISOString(), ...input });
    },
    onSuccess: (r) => {
      setBreakdown(null);
      toast(r.existing ? t("request.existing") : t("request.sent", { n: r.notifiedSellers }));
      router.push(`/request/${r.requestId}`);
    },
    onError: () => toast(t("ui.error"), "stop"),
  });
}
