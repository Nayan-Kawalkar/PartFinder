"use client";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { MachineForm } from "@/components/machine-form";
import { Page } from "@/components/shell";
import { LoadError, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";

export default function EditMachinePage() {
  const { id } = useParams<{ id: string }>();
  const { data, isError, refetch } = useQuery({ queryKey: ["machine", id], queryFn: () => api.getMachine(id) });
  return (
    <Page title={t("machines.edit")} back>
      {isError ? <LoadError retry={() => void refetch()} /> : !data ? <Skeleton className="h-96" /> : <MachineForm key={data.id} saved={data} />}
    </Page>
  );
}
