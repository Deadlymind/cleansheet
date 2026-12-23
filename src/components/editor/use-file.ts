"use client";
/** The open file: how it gets here, what has been done to it, and how all of that survives a reload. */
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { faultText } from "@/components/faults";
import type { ExportOptions } from "@/engine/export";
import { washOrder } from "@/engine/findings";
import { openProgramme } from "@/engine/programme";
import { acceptedFiles } from "@/engine/read";
import { isSample, sampleFile, type SampleId } from "@/engine/sample";
import { locale, t } from "@/i18n";
import { readKey, toast, useDraft, useHistory, useIntake, writeKey } from "@/kit";
import { collect, handOver } from "@/lib/hand-over";
import { useNotKept } from "@/lib/not-kept";
import { tableFrom } from "@/lib/pasted";
import { keepProgramme } from "@/lib/programmes";
import { belongs, editorKeys, fileOf as storedFile, keepFile } from "@/lib/saved";
import { faultFrom } from "@/machine/client";
import { type Kept, type Marks, readKept, readsNow, type Widths } from "./kept";
import { TableSource } from "./table-source";
import { isTouched, newId, sheetOf, startWork, withSheet, type Work } from "./work";

export type Opened = { token: number; file: File; sample: SampleId | null; language: string; sheets: readonly string[]; /** Those of them that Excel does not show. */ hidden: readonly string[] };
const noMarks: Marks = { chosen: [], refused: [] };
const isProgrammeFile = (file: File) => /\.json$/i.test(file.name);

/** Waits until something has happened, but not longer than `most` milliseconds. */
async function until(test: () => boolean, most: number): Promise<boolean> {
  const end = performance.now() + most;
  while (!test() && performance.now() < end) await new Promise((resolve) => setTimeout(resolve, 40));
  return test();
}
const awaited = () => typeof window !== "undefined" && /[?&](receive|shared)=/.test(window.location.search);

export function useFile() {
  const router = useRouter();
  const [source] = useState(() => new TableSource());
  const line = useHistory<Work>(() => startWork(), 100);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [marks, setMarks] = useState<Marks>(noMarks);
  const [widths, setWidths] = useState<Widths>({});
  const [options, setOptions] = useState<Partial<ExportOptions>>({});
  const [title, setTitle] = useState("");
  /** The file that was open before this one. */
  const [last, setLast] = useState<string | null>(null);
  const [unsafe, setUnsafe] = useState(false);
  /** The files that are known to be in the browser's storage. A large one takes a while to get there. */
  const [safe, setSafe] = useState<readonly File[]>([]);
  /** Another app or the phone's share menu has announced a file. */
  const [expected] = useState(awaited);
  const stored = useRef<Kept | null>(null);
  /** Work whose file the browser no longer has. It waits for somebody to open the file again. */
  const lost = useRef<Kept | null>(null);
  const begun = useRef(false);
  const ready = useRef(false);
  const arrived = useRef(false);
  const latest = useRef<{ opened: Opened | null; kept: Kept | null }>({ opened: null, kept: null });

  const work = line.value;
  const kept = useMemo((): Kept | null => {
    if (!opened || (opened.sample && !isTouched(work))) return null;
    const { file, sample, language } = opened;
    return { reads: readsNow, name: file.name, size: file.size, language, sample, work, widths, marks, options, title };
  }, [opened, work, widths, marks, options, title]);

  /** The file that belongs to a stored draft. */
  const fileOf = async (work: Kept): Promise<File | null> => (work.sample ? sampleFile(work.sample) : storedFile(work));
  const keep = (file: File) =>
    keepFile(file).then(
      () => {
        setUnsafe(false);
        setSafe((now) => (now.includes(file) ? now : [...now, file]));
      },
      () => setUnsafe(true),
    );
  const missFile = (work: Kept) => {
    lost.current = work;
    toast.error(t("{name} is no longer kept in this browser. Open the file again.", { name: work.name }));
  };
  const open = async (file: File, { sample = null, from = null }: { sample?: SampleId | null; from?: Kept | null } = {}): Promise<boolean> => {
    setOpening(file.name);
    const language = from?.language ?? locale();
    try {
      const made = await source.open({ name: file.name, file, language, columnName: t("Column {index}") });
      if (!made) return false;
      const back = from && made.sheets.includes(from.work.sheet) ? from : null;
      line.reset(back ? back.work : startWork(made.sheet));
      setOpened({ token: made.token, file, sample, language, sheets: made.sheets, hidden: made.hidden });
      setMarks(back?.marks ?? noMarks);
      setWidths(back?.widths ?? {});
      setOptions(back?.options ?? {});
      setTitle(back?.title ?? "");
      if (!sample) void keep(file);
      return true;
    } catch (error) {
      toast.error(t("Couldn't open {file}", { file: file.name }), { id: "open", description: faultText(faultFrom(error)) });
      return false;
    } finally {
      setOpening((now) => (now === file.name ? null : now));
    }
  };

  /** Goes on with other work in place of the current one. */
  const change = async (back: Kept | null) => {
    if (!back) return;
    const file = await fileOf(back);
    if (file) await open(file, { sample: back.sample, from: back });
    else missFile(back);
  };
  const draft = useDraft<Kept>(editorKeys.work, kept, (value) => {
    // Later on this is the work of another tab, which somebody wants to see here.
    if (begun.current) void change(readKept(value));
    else stored.current = readKept(value);
  });

  // Opening a file takes a while, and people go on working meanwhile.
  useEffect(() => {
    latest.current = { opened, kept };
  });

  const keepLast = async (file: File, from: Kept) => {
    const kept = await writeKey(editorKeys.last, { file, kept: from }).then(
      () => true,
      () => false,
    );
    if (kept) setLast(file.name);
  };
  /** Nobody loses work by opening another file: the one before stays within reach. */
  const putAside = async () => {
    const back = stored.current;
    stored.current = null;
    const now = latest.current;
    if (now.opened) {
      if (!now.opened.sample && now.kept && isTouched(now.kept.work)) await keepLast(now.opened.file, now.kept);
    } else if (back && !back.sample && isTouched(back.work)) {
      const file = await fileOf(back);
      if (file) await keepLast(file, back);
    }
  };

  const openSample = async (id: SampleId, kinds: string | null = null) => {
    await putAside();
    if (!(await open(await sampleFile(id), { sample: id })) || !kinds) return;
    // The home page sends its table along with the steps that were done there.
    const wanted = new Set(kinds.split(","));
    await source.reported();
    const made = await source.machine.call("wash", { chosen: [], refused: [], kinds: washOrder.filter((kind) => wanted.has(kind)), id: newId() });
    line.set((now) => withSheet(now, { steps: [...sheetOf(now).steps, ...made] }));
  };
  const openOwn = async (file: File) => {
    // What is stored has to be read before it is replaced.
    await until(() => ready.current, 4000);
    await putAside();
    const from = lost.current && belongs(lost.current, file) ? lost.current : null;
    lost.current = null;
    if (await open(file, { from })) return;
    // A first file that cannot be read should not leave an empty page behind.
    if (!latest.current.opened) await open(await sampleFile("socks"), { sample: "socks" });
  };
  /** Opens the cells that somebody has copied in a spreadsheet. */
  const openCopied = async () => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      toast.error(t("The browser did not let this page see what you have copied."), { id: "paste", description: t("Paste it on the start page instead. There it opens as a table.") });
      return;
    }
    const table = tableFrom(text);
    if (table) await openOwn(table);
    else toast.info(t("What you have copied is no table."), { id: "paste", description: t("Copy some cells in a spreadsheet, together with their headings.") });
  };
  const goBack = async () => {
    const value = await readKey<{ file?: unknown; kept?: unknown }>(editorKeys.last).catch(() => undefined);
    const from = readKept(value?.kept);
    if (!from || !(value?.file instanceof File)) return;
    setLast(null);
    await putAside();
    await open(value.file, { from });
  };

  const intake = useIntake({
    accept: `${acceptedFiles},.json`,
    multiple: true,
    dropText: t("Drop to open this file"),
    onFiles: (files) => {
      arrived.current = true;
      const tables = files.filter((file) => !isProgrammeFile(file));
      for (const file of files.filter(isProgrammeFile)) {
        void file.text().then(async (text) => {
          const programme = openProgramme(text);
          if (!programme) toast.error(t("{name} is not a CleanSheet programme.", { name: file.name }));
          else {
            await keepProgramme(programme).catch(() => undefined);
            toast.success(t("“{name}” is among your programmes now.", { name: programme.name }));
          }
        });
      }
      if (tables.length > 1) {
        handOver(tables);
        router.push("/batch/");
      } else if (tables.length) void openOwn(tables[0]);
    },
  });

  // Work is worth nothing without its file, and another tab may have let go of it.
  const own = opened && !opened.sample ? opened.file : null;
  const keepOwn = useEffectEvent((file: File) => void keep(file));
  useEffect(() => {
    if (draft.savedAt && own) keepOwn(own);
  }, [draft.savedAt, own]);

  const begin = useEffectEvent(async () => {
    const before = await readKey<{ file?: unknown }>(editorKeys.last).catch(() => undefined);
    if (before?.file instanceof File) setLast(before.file.name);
    const address = new URL(window.location.href);
    const [sample, kinds] = ["sample", "wash"].map((name) => address.searchParams.get(name));
    if (sample !== null || kinds !== null) {
      address.searchParams.delete("sample");
      address.searchParams.delete("wash");
      window.history.replaceState(window.history.state, "", address);
    }
    const brought = collect();
    if (brought.length) return openOwn(brought[0]);
    if (expected) await until(() => arrived.current, 8000);
    if (arrived.current) return;
    if (isSample(sample)) return openSample(sample, kinds);
    const back = stored.current;
    const file = back && (await fileOf(back));
    if (arrived.current) return;
    if (back && file && (await open(file, { sample: back.sample, from: back }))) {
      stored.current = null;
      return;
    }
    if (back && !file) missFile(back);
    return openSample("socks");
  });
  useEffect(() => {
    if (!draft.ready || begun.current) return;
    begun.current = true;
    ready.current = true;
    void Promise.resolve().then(() => begin());
  }, [draft.ready]);
  useEffect(
    () => () => {
      begun.current = false;
      source.close();
    },
    [source],
  );

  const refused = draft.refused || unsafe;
  // The steps are noted at once when the page closes. The file cannot be, so until it is stored they would be worth nothing.
  const storing = own !== null && !safe.includes(own);
  useNotKept(kept !== null && (refused || storing));

  return {
    source,
    line,
    work,
    opened,
    /** The name of a file on its way in. */
    opening,
    expected,
    marks,
    setMarks,
    widths,
    setWidths,
    options,
    setOptions,
    title,
    setTitle,
    last,
    goBack: () => void goBack(),
    openSample: (id: SampleId) => void openSample(id),
    openTable: (table: File) => void openOwn(table),
    openCopied: () => void openCopied(),
    intake,
    /** The table on the page, not an older one that is still in the storage. */
    savedAt: kept ? draft.savedAt : null,
    /** A change waits to be written, or the file is still on its way into the storage. */
    pending: draft.pending || storing,
    /** The browser has no room or gives none. */
    refused,
  };
}
export type OpenFile = ReturnType<typeof useFile>;
