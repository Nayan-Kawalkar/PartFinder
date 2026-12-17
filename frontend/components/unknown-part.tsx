"use client";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { useSendRequest } from "@/lib/use-send-request";
import { Photo } from "./photo";
import { Button, Field, Sheet } from "./ui";

/**
 * Last resort when nothing in the catalog fits: ask nearby sellers with a photo and a description.
 * `main` makes it the page's main button. `description` is what the photo already told us.
 */
export function UnknownPart({ photoUrl = null, description = "", ask = t("unknown.ask"), main }: { photoUrl?: string | null; description?: string; ask?: string; main?: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(description);
  const send = useSendRequest();
  return (
    <>
      {main ? <Button variant="urgent" big full onClick={() => setOpen(true)}>{t("unknown.send")}</Button> : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <p className="text-muted">{ask}</p>
          <Button variant="outline" onClick={() => setOpen(true)}>{t("unknown.describe")}</Button>
        </div>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={t("unknown.title")}>
        <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); send.mutate({ partId: null, description: text.trim(), photoUrl, allowSubstitutes: true, radiusM: 5000 }); }}>
          {photoUrl && (
            <div className="flex items-center gap-3"><Photo src={photoUrl} alt={t("scan.photoAlt")} className="size-20 shrink-0 rounded-control object-cover" /><p className="text-muted">{t("unknown.photo")}</p></div>
          )}
          <Field label={t("unknown.label")} hint={t("unknown.hint")}>
            <textarea className="field min-h-28" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} required minLength={5} />
          </Field>
          <Button type="submit" variant="urgent" big full busy={send.isPending} disabled={text.trim().length < 5}>{t("unknown.send")}</Button>
        </form>
      </Sheet>
    </>
  );
}
