/** What this app keeps in the browser's storage: the work in the editor with its files, and a list of all of it for the privacy page. */
import { readKey, removeKey, writeKey } from "@/kit";
import { savedProgrammes } from "./programmes";

/** The work in the editor, the files that belong to it, and the table that was open before with its work. */
export const editorKeys = { work: "editor", files: "editor-file", last: "editor-last" } as const;
const batchKey = "batch";
/** Where the kit puts the work of a second tab. */
const asideOf = (key: string): string => `${key}~other`;

const read = (key: string): Promise<unknown> => readKey<unknown>(key).catch(() => undefined);
const filesIn = (value: unknown): File[] => (Array.isArray(value) ? value : [value]).filter((one) => one instanceof File);
const inside = (value: unknown): Partial<Record<string, unknown>> => (typeof value === "object" && value !== null ? value : {});

type Named = { name: string; size: number };
const belongs = (work: Partial<Record<keyof Named, unknown>>, file: File): boolean => work.name === file.name && work.size === file.size;

/** The file that belongs to a piece of work. */
export async function fileOf(work: Named): Promise<File | null> {
  const [files, last] = await Promise.all([read(editorKeys.files), read(editorKeys.last)]);
  return [...filesIn(files), ...filesIn(inside(last).file)].find((file) => belongs(work, file)) ?? null;
}

/** Keeps a file, and lets go of those that no work belongs to any more. Two tabs may each have a table open. */
export async function keepFile(file: File): Promise<void> {
  const [stored, ...works] = await Promise.all([readKey<unknown>(editorKeys.files), read(editorKeys.work), read(asideOf(editorKeys.work))]);
  const files = filesIn(stored);
  const others = files.filter((one) => !belongs(one, file) && works.some((work) => belongs(inside(inside(work).value), one)));
  const there = files.some((one) => belongs(one, file) && one.lastModified === file.lastModified);
  if (!there || others.length < files.length - 1) await writeKey(editorKeys.files, [file, ...others]);
}

export type Saved = { tables: readonly string[]; files: number; programmes: number };

export async function whatIsSaved(): Promise<Saved> {
  const [files, last, batch, programmes] = await Promise.all([read(editorKeys.files), read(editorKeys.last), read(batchKey), savedProgrammes()]);
  const many = inside(inside(batch).value).files;
  const tables = [...filesIn(files), ...filesIn(inside(last).file)].map(({ name }) => name);
  return { tables: [...new Set(tables)], files: Array.isArray(many) ? many.length : 0, programmes: programmes.length };
}

export async function clearSaved(): Promise<void> {
  const keys = [...Object.values(editorKeys), asideOf(editorKeys.work), batchKey, asideOf(batchKey), "programmes"];
  await Promise.all(keys.map((key) => removeKey(key).catch(() => undefined)));
}
