/** Programmes that were saved on this device. */
import { type Programme, readProgramme } from "@/engine/programme";
import { readKey, writeKey } from "@/kit";

const key = "programmes";
const changed = "cleansheet-programmes";

export async function savedProgrammes(): Promise<Programme[]> {
  const stored = await readKey<unknown>(key).catch(() => undefined);
  return Array.isArray(stored) ? stored.flatMap((entry) => readProgramme(entry) ?? []) : [];
}

async function store(programmes: readonly Programme[]): Promise<void> {
  await writeKey(key, programmes);
  window.dispatchEvent(new Event(changed));
}

/** Adds a programme, or replaces the one with the same id. The newest stands first. */
export async function keepProgramme(programme: Programme): Promise<void> {
  await store([programme, ...(await savedProgrammes()).filter(({ id }) => id !== programme.id)]);
}

export async function removeProgramme(id: string): Promise<void> {
  await store((await savedProgrammes()).filter((programme) => programme.id !== id));
}

/** Calls back whenever the list has changed. Returns a way to stop. */
export function onProgrammes(tell: () => void): () => void {
  window.addEventListener(changed, tell);
  return () => window.removeEventListener(changed, tell);
}
