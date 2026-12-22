/** What this app keeps in the browser's storage, so that the privacy page can show it and clear it. */
import { readKey, removeKey } from "@/kit";
import { savedProgrammes } from "./programmes";

/** The table in the editor, and the file it came from. */
export const editorKeys = { work: "editor", file: "editor-file", last: "editor-last" } as const;
const batchKey = "batch";

export type Saved = { table: string | null; files: number; programmes: number };

const nameIn = (value: unknown): string | null => (value instanceof File ? value.name : null);

export async function whatIsSaved(): Promise<Saved> {
  const read = (key: string) => readKey<unknown>(key).catch(() => undefined);
  const [file, last, batch, programmes] = await Promise.all([read(editorKeys.file), read(editorKeys.last), read(batchKey), savedProgrammes()]);
  const files = (batch as { value?: { files?: unknown } } | undefined)?.value?.files;
  return { table: nameIn(file) ?? nameIn((last as { file?: unknown } | undefined)?.file), files: Array.isArray(files) ? files.length : 0, programmes: programmes.length };
}

export async function clearSaved(): Promise<void> {
  await Promise.all([...Object.values(editorKeys), batchKey, "programmes"].map((key) => removeKey(key).catch(() => undefined)));
}
