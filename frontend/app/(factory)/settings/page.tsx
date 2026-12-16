"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FactoryForm } from "@/components/profile-forms";
import { Account } from "@/components/session";
import { Page } from "@/components/shell";
import { LoadError, Skeleton, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { useFactory } from "@/lib/hooks";
import { t } from "@/lib/i18n";

export default function SettingsPage() {
  const client = useQueryClient();
  const { data, isError, refetch } = useFactory();
  const save = useMutation({
    mutationFn: api.saveFactory,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["factory"] });
      toast(t("settings.saved"));
    },
    onError: () => toast(t("ui.error"), "stop"),
  });
  return (
    <Page title={t("settings.title")}>
      {isError ? <LoadError retry={() => void refetch()} /> : data ? <FactoryForm saved={data} submit={t("ui.save")} busy={save.isPending} onSave={save.mutate} /> : <Skeleton className="h-96" />}
      <Account side="factory" />
    </Page>
  );
}
