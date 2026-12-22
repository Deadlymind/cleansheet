"use client";
/** Brings columns over from a second table: another sheet of this file, or another file. */
import { FolderOpen } from "lucide-react";
import { useRef, useState } from "react";
import { faultText } from "@/components/faults";
import { acceptedFiles } from "@/engine/read";
import { locale, t } from "@/i18n";
import { toast } from "@/kit";
import { amount, counted, share } from "@/lib/figures";
import { faultFrom } from "@/machine/client";
import type { Calls } from "@/machine/types";
import { newId } from "../work";
import { Check, Choice, ColumnChoice, TextLine } from "./fields";
import type { FormProps } from "./form-props";

/** A smaller share of matches than this is chance. */
const hardly = 0.05;

type Second = { file: File; sheets: readonly string[]; sheet: string; columns: Calls["peek"]["out"]["columns"]; rows: number; key: string; bring: readonly string[] };

export function LookupForm({ desk, job, set }: FormProps<"lookup">) {
  const picker = useRef<HTMLInputElement>(null);
  const [second, setSecond] = useState<Second | null>(null);
  const [busy, setBusy] = useState(false);
  const { opened, work } = desk.file;
  const { machine } = desk.source;
  const others = (opened?.sheets ?? []).filter((sheet) => sheet !== work.sheet);

  /** Fetches the chosen columns and puts them into the step. */
  const bring = async (next: Second, column = job.column) => {
    setSecond(next);
    if (!next.bring.length) return desk.setJob((now) => (now.kind === "lookup" ? { ...now, column, table: { ...now.table, columns: [] } } : now));
    const table = await machine.call("lookup", { sheet: next.sheet, reading: {}, key: next.key, columns: next.bring, id: newId(), name: next.sheet && next.sheets.length > 1 ? next.sheet : next.file.name });
    desk.setJob((now) => (now.kind === "lookup" ? { ...now, column, table } : now));
  };
  /** Compares a column with those of the second table. The one that matches best is most likely the right one. */
  const compare = async (sheet: string, column: string) => {
    const { columns, rows } = await machine.call("peek", { sheet, reading: {}, column, at: desk.at });
    return { column, columns, rows, best: columns.reduce((a, b) => (b.share > a.share ? b : a), columns[0]) };
  };
  const look = async (from: Pick<Second, "file" | "sheets" | "sheet">, column = job.column, tries: readonly string[] = []) => {
    let found = await compare(from.sheet, column);
    // Nobody has chosen a column yet, so the pair that belongs together is found by trying.
    for (const other of found.best.share < hardly ? tries : []) {
      const next = await compare(from.sheet, other);
      if (next.best.share > found.best.share) found = next;
    }
    const { columns, rows, best } = found;
    await bring({ ...from, columns, rows, key: best.id, bring: columns.filter(({ id }) => id !== best.id).map(({ id }) => id) }, found.column);
  };
  const open = async (file: File, sheet?: string) => {
    setBusy(true);
    try {
      const made = await machine.call("open", { slot: "second", name: file.name, file, language: locale(), columnName: t("Column {index}") });
      const rest = desk.columns.map(({ id }) => id).filter((id) => id !== job.column);
      await look({ file, sheets: made.sheets, sheet: sheet ?? made.sheet }, job.column, rest.slice(0, 40));
    } catch (error) {
      toast.error(t("Couldn't open {file}", { file: file.name }), { id: "open", description: faultText(faultFrom(error)) });
    } finally {
      setBusy(false);
    }
  };
  const { table } = job;
  const matched = second?.columns.find(({ id }) => id === second.key);
  const { effect } = desk;
  return (
    <>
      <p className="form-story">Finds each row’s partner in a second table and brings its columns over.</p>
      <ColumnChoice
        label="Look for the values of"
        columns={desk.columns}
        value={job.column}
        onChange={(column) => {
          set({ ...job, column });
          if (second) void look(second, column);
        }}
      />
      <fieldset className="form-set">
        <legend className="form-name">Second table</legend>
        {table.id && !second ? <p data-user-content="">{t("{name}, matched by “{column}”", { name: table.name, column: table.key })}</p> : null}
        {second ? (
          <p data-user-content="">
            <strong>{second.file === opened?.file ? second.sheet : second.file.name}</strong> {counted(second.rows, "{count} row", "{count} rows")}
          </p>
        ) : null}
        <div className="button-row">
          {opened
            ? others.map((sheet) => (
                <button key={sheet} type="button" className="small-button" disabled={busy} aria-pressed={second?.file === opened.file && second.sheet === sheet} onClick={() => void open(opened.file, sheet)} data-user-content="">
                  {t("Worksheet “{name}”", { name: sheet })}
                </button>
              ))
            : null}
          <button type="button" className="small-button" disabled={busy} onClick={() => picker.current?.click()}>
            <FolderOpen size={17} aria-hidden="true" />
            {busy ? "Reading your file…" : "Open a second file"}
          </button>
        </div>
        <input
          ref={picker}
          type="file"
          hidden
          accept={acceptedFiles}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void open(file);
          }}
        />
        {second && second.file !== opened?.file && second.sheets.length > 1 ? <Choice label="Worksheet" value={second.sheet} options={second.sheets.map((sheet) => ({ value: sheet, label: sheet }))} onChange={(sheet) => void look({ ...second, sheet })} /> : null}
      </fieldset>
      {second ? (
        <>
          <Choice label="Matches this column there" value={second.key} options={second.columns.map(({ id, name, share: hits }) => ({ value: id, label: `${name} (${share(hits, 1)})` }))} onChange={(key) => void bring({ ...second, key, bring: second.bring.filter((id) => id !== key) })} />
          {matched && matched.share < hardly ? <p className="form-fault">Hardly any value is found there. Is it the right column?</p> : null}
          <fieldset className="form-set">
            <legend className="form-name">Bring these columns over</legend>
            <ul className="pick-list">
              {second.columns
                .filter(({ id }) => id !== second.key)
                .map(({ id, name, samples }) => (
                  <li key={id}>
                    <label className="check" data-user-content="">
                      <input type="checkbox" checked={second.bring.includes(id)} onChange={(event) => void bring({ ...second, bring: second.columns.filter((column) => (column.id === id ? event.target.checked : second.bring.includes(column.id))).map((column) => column.id) })} />
                      <span dir="auto">
                        {name}
                        <small>{samples.join(", ").slice(0, 60)}</small>
                      </span>
                    </label>
                  </li>
                ))}
            </ul>
          </fieldset>
        </>
      ) : null}
      {table.id ? (
        <>
          <Check checked={job.loose} onChange={(loose) => set({ ...job, loose })}>
            Ignore capitals and extra spaces
          </Check>
          <TextLine label="Write this where there is no match" value={job.otherwise} onChange={(otherwise) => set({ ...job, otherwise })} placeholder={t("(empty)")} />
          {effect ? (
            <ul className="match-facts" data-user-content="">
              <li>{counted(Math.max(0, effect.size.before - effect.unread), "{count} row has a match", "{count} rows have a match")}</li>
              {effect.unread ? <li data-tone="red">{counted(effect.unread, "{count} row has none", "{count} rows have none")}</li> : null}
              {effect.doubtful ? <li data-tone="ochre">{t("{count} found more than one match and take the first", { count: amount(effect.doubtful) })}</li> : null}
            </ul>
          ) : null}
        </>
      ) : null}
    </>
  );
}
