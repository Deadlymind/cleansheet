"use client";
/** Options of the tools that work on whole columns. */
import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw } from "lucide-react";
import { signName } from "@/components/steps/words";
import { cut, type JobOf, type SplitAt } from "@/engine/steps";
import type { Column } from "@/engine/table";
import { t } from "@/i18n";
import { stageKey, useAnswer } from "../use-answer";
import { Check, Choice, ColumnChoice, ColumnName, Radios, TextLine } from "./fields";
import type { FormProps } from "./form-props";

export function LayoutForm({ desk, job, set }: FormProps<"layout">) {
  const names = new Map(desk.columns.map(({ id, name }) => [id, name]));
  const gone = job.dropped.flatMap((id): Column[] => (names.has(id) ? [{ id, name: names.get(id) ?? "" }] : []));
  const move = (index: number, by: number) => {
    const columns = [...job.columns];
    columns.splice(index + by, 0, ...columns.splice(index, 1));
    set({ ...job, columns });
  };
  const changed = gone.length > 0 || job.columns.some(({ id, name }, index) => desk.columns[index]?.id !== id || desk.columns[index].name !== name);
  return (
    <>
      <ol className="layout-list">
        {job.columns.map(({ id, name }, index) => (
          <li key={id}>
            <input
              className="field"
              value={name}
              spellCheck={false}
              dir="auto"
              data-user-content=""
              aria-label={t("Name of column {index}", { index: index + 1 })}
              title={name === names.get(id) ? undefined : t("Originally “{name}”", { name: names.get(id) ?? "" })}
              onChange={(event) => set({ ...job, columns: job.columns.map((column) => (column.id === id ? { id, name: event.target.value } : column)) })}
            />
            <button type="button" className="icon-button" aria-label={t("Move {name} up", { name })} title={t("Move up")} disabled={!index} onClick={() => move(index, -1)}>
              <ArrowUp size={18} aria-hidden="true" />
            </button>
            <button type="button" className="icon-button" aria-label={t("Move {name} down", { name })} title={t("Move down")} disabled={index === job.columns.length - 1} onClick={() => move(index, 1)}>
              <ArrowDown size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={t("Delete {name}", { name })}
              title={job.columns.length > 1 ? t("Delete column") : t("Keep at least one column.")}
              disabled={job.columns.length < 2}
              onClick={() => set({ ...job, columns: job.columns.filter((column) => column.id !== id), dropped: [...job.dropped, id] })}
            >
              <Eye size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
        {gone.map(({ id, name }) => (
          <li key={id} data-gone="">
            <ColumnName name={name} kind={desk.kinds.get(id)} />
            <button type="button" className="icon-button" aria-label={t("Restore {name}", { name })} title={t("Restore column")} onClick={() => set({ ...job, columns: [...job.columns, { id, name }], dropped: job.dropped.filter((one) => one !== id) })}>
              <EyeOff size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="text-button" disabled={!changed} onClick={() => set({ ...job, columns: desk.columns, dropped: [] })}>
        <RotateCcw size={16} aria-hidden="true" />
        Reset
      </button>
    </>
  );
}

const signs = [" ", ",", ";", "-", "/", "|", "@", "\n", "\t"] as const;
type Sign = (typeof signs)[number] | "own";
/** Which sign stands between the parts. Anything else can be typed. */
function SignChoice({ label, value, none, onChange }: { label: string; value: string; none?: string; onChange: (value: string) => void }) {
  const known = (signs as readonly string[]).includes(value) || (none !== undefined && value === "");
  return (
    <>
      <Choice<Sign | "">
        label={label}
        value={known ? (value as Sign | "") : "own"}
        onChange={(sign) => onChange(sign === "own" ? ", " : sign)}
        options={[...signs.map((sign) => ({ value: sign, label: signName(sign) })), ...(none === undefined ? [] : [{ value: "" as const, label: none }]), { value: "own", label: t("Something else") }]}
      />
      {known ? null : <TextLine label="Separator" value={value} onChange={onChange} />}
    </>
  );
}

const mostParts = 20;
export function SplitForm({ desk, job, set }: FormProps<"split">) {
  const name = desk.columns.find(({ id }) => id === job.column)?.name ?? "";
  const { value: answer } = useAnswer(`${stageKey(desk)} ${job.column}`, () => desk.source.machine.call("values", { column: job.column, search: "", at: desk.at }));
  const values = answer?.values ?? [];
  const partsOf = (by: string, at: SplitAt, from = values) => Math.max(2, ...from.map(([value]) => cut(value, by, at, mostParts).length));
  const usual = (title: string, count: number) => Array.from({ length: count }, (_, index) => `${title} ${index + 1}`);
  /** The columns get new names until somebody has written some. */
  const own = job.names.some((one, index) => one !== `${name} ${index + 1}`);
  const change = (more: Partial<JobOf<"split">>) => {
    const next = { ...job, ...more };
    set({ ...next, names: more.names ?? usual(name, partsOf(next.by, next.at)).map((one, index) => (own ? (job.names[index] ?? one) : one)) });
  };
  /** Another column gets other names. How many parts its texts have is only known once they are here. */
  const choose = async (column: string) => {
    const title = desk.columns.find(({ id }) => id === column)?.name ?? "";
    set({ ...job, column, names: usual(title, 2) });
    if (job.at !== "every") return;
    const { values: texts } = await desk.source.machine.call("values", { column, search: "", at: desk.at });
    desk.setJob((now) => (now.kind === "split" && now.column === column ? { ...now, names: usual(title, partsOf(now.by, now.at, texts)) } : now));
  };
  const example = values.find(([value]) => cut(value, job.by, job.at, mostParts).length > 1)?.[0];
  return (
    <>
      <ColumnChoice label="Column" columns={desk.columns} value={job.column} onChange={(column) => void choose(column)} />
      <SignChoice label="Cut at" value={job.by} onChange={(by) => change({ by })} />
      <Radios
        legend="Where"
        value={job.at}
        onChange={(at) => change({ at })}
        options={[
          { value: "first", label: t("At the first one") },
          { value: "last", label: t("At the last one") },
          { value: "every", label: t("At every one") },
        ]}
      />
      {answer ? (
        example === undefined ? (
          <p className="form-fault">This sign is in none of the cells.</p>
        ) : (
          <p className="cut-example" data-user-content="" dir="auto">
            {cut(example, job.by, job.at, job.names.length).map((part, index) => (
              <span key={index}>{part || "…"}</span>
            ))}
          </p>
        )
      ) : null}
      <fieldset className="form-set">
        <legend className="form-name">New columns</legend>
        {job.names.map((one, index) => (
          <input key={index} className="field" dir="auto" spellCheck={false} data-user-content="" aria-label={t("Name of new column {index}", { index: index + 1 })} value={one} onChange={(event) => set({ ...job, names: job.names.map((old, place) => (place === index ? event.target.value : old)) })} />
        ))}
        {job.at === "every" ? (
          <div className="tick-all">
            <button type="button" className="text-button" disabled={job.names.length >= mostParts} onClick={() => change({ names: [...job.names, `${name} ${job.names.length + 1}`] })}>
              One more
            </button>
            <button type="button" className="text-button" disabled={job.names.length <= 2} onClick={() => change({ names: job.names.slice(0, -1) })}>
              One less
            </button>
          </div>
        ) : null}
      </fieldset>
      <Check checked={job.keep} onChange={(keep) => set({ ...job, keep })}>
        Keep the column as well
      </Check>
    </>
  );
}

export function JoinForm({ desk, job, set }: FormProps<"join">) {
  const usual = (ids: readonly string[]) => ids.map((id) => desk.columns.find((column) => column.id === id)?.name ?? "").join(" ");
  const pick = (columns: readonly string[]) => set({ ...job, columns, name: job.name === usual(job.columns) ? usual(columns) : job.name });
  const move = (index: number) => {
    const columns = [...job.columns];
    columns.splice(index - 1, 0, ...columns.splice(index, 1));
    pick(columns);
  };
  const free = desk.columns.filter(({ id }) => !job.columns.includes(id));
  return (
    <>
      <fieldset className="form-set">
        <legend className="form-name">Join these columns, in this order</legend>
        <ol className="layout-list">
          {job.columns.map((id, index) => {
            const name = desk.columns.find((column) => column.id === id)?.name ?? t("(missing)");
            return (
              <li key={id}>
                <ColumnName name={name} kind={desk.kinds.get(id)} />
                <button type="button" className="icon-button" aria-label={t("Move {name} up", { name })} title={t("Move up")} disabled={!index} onClick={() => move(index)}>
                  <ArrowUp size={18} aria-hidden="true" />
                </button>
                <button type="button" className="icon-button" aria-label={t("Leave out {name}", { name })} title={t("Leave out")} onClick={() => pick(job.columns.filter((one) => one !== id))}>
                  <Eye size={18} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
        {free.length ? (
          <select className="field" aria-label="Add a column" value="" onChange={(event) => pick([...job.columns, event.target.value])} data-user-content="">
            <option value="">{t("Add a column")}</option>
            {free.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        ) : null}
      </fieldset>
      <SignChoice label="Put between them" value={job.by} none={t("Nothing")} onChange={(by) => set({ ...job, by })} />
      <TextLine label="Name of the new column" value={job.name} onChange={(name) => set({ ...job, name })} fault={job.name.trim() ? undefined : "Column names cannot be empty."} />
      <Check checked={job.keep} onChange={(keep) => set({ ...job, keep })}>
        Keep the columns as well
      </Check>
    </>
  );
}
