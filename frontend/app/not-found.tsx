import { LinkButton } from "@/components/ui";
import { t } from "@/lib/i18n";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-5 p-5">
      <h1 className="display text-5xl">{t("notFound.title")}</h1>
      <p className="text-lg text-muted">{t("notFound.text")}</p>
      <LinkButton href="/" big>{t("impact.home")}</LinkButton>
    </main>
  );
}
