"use client";
/** Cells that somebody has copied in a spreadsheet and pastes on a page. */
import { useEffect, useEffectEvent } from "react";
import { fileFromClipboard } from "@/engine/export";
import { t } from "@/i18n";
import { isWriting } from "@/kit";

/** What is pasted, unless a text field or a window in front has a use for it. Copied files come in as files. */
export function textFrom(event: ClipboardEvent): string | null {
  const data = event.clipboardData;
  if (!data || event.defaultPrevented || isWriting(event.target) || document.querySelector("dialog:modal")) return null;
  // Copied cells bring a picture of themselves along, and a copied file its name.
  if ([...data.files].some(({ type }) => !type.startsWith("image/"))) return null;
  return data.getData("text/plain") || null;
}

/** Pasted cells as a table of their own, or null when they are no table. */
export const tableFrom = (text: string): File | null => fileFromClipboard(text, t("Pasted table"));

/** For pages without an open table: what is pasted there is a new one. */
export function usePastedTable(take: (file: File) => void): void {
  const pasted = useEffectEvent((event: ClipboardEvent) => {
    const table = tableFrom(textFrom(event) ?? "");
    if (!table) return;
    event.preventDefault();
    take(table);
  });
  useEffect(() => {
    // Early, because the picture of the cells would be taken for a file.
    const listen = (event: ClipboardEvent) => pasted(event);
    window.addEventListener("paste", listen, true);
    return () => window.removeEventListener("paste", listen, true);
  }, []);
}
