"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { counted } from "@/lib/figures";
import { clearSaved, type Saved, whatIsSaved } from "@/lib/saved";
import { useLocale } from "@/use-locale";

/** What the app has kept on this device, with a button that clears it. */
export function SavedWork() {
  useLocale();
  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => {
    let current = true;
    void whatIsSaved().then((found) => current && setSaved(found));
    return () => {
      current = false;
    };
  }, []);
  const nothing = !saved || (!saved.table && !saved.files && !saved.programmes);
  const clear = async () => {
    await clearSaved();
    setSaved(await whatIsSaved());
    toast.success(t("Cleared the saved work"));
  };
  return (
    <div className="saved" data-user-content="">
      <dl>
        <div>
          <dt>{t("Table in the editor")}</dt>
          <dd>{saved?.table ?? t("none")}</dd>
        </div>
        <div>
          <dt>{t("Many files")}</dt>
          <dd>{saved?.files ? counted(saved.files, "{count} file", "{count} files") : t("none")}</dd>
        </div>
        <div>
          <dt>{t("Programmes")}</dt>
          <dd>{saved?.programmes ? String(saved.programmes) : t("none")}</dd>
        </div>
      </dl>
      <button type="button" className="btn" disabled={nothing} onClick={() => void clear()}>
        {t("Clear saved work")}
      </button>
    </div>
  );
}
