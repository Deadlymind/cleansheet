"use client";
import type { ReactNode } from "react";
import { useId, useState } from "react";
import { KindIcon } from "@/components/profile/kinds";
import type { ColumnKind } from "@/engine/profile";
import type { Column, Columns } from "@/engine/table";

type Option<Value extends string> = { value: Value; label: string };

/** A choice from a list. The options are shown as they are, so pass them through `t()`. */
export function Choice<Value extends string>({ label, value, options, onChange }: { label: string; value: Value; options: readonly Option<Value>[]; onChange: (value: Value) => void }) {
  return (
    <label className="form-line">
      <span className="form-name">{label}</span>
      <select className="field" value={value} onChange={(event) => onChange(event.target.value as Value)} data-user-content="">
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** One of a few, all of them in sight. */
export function Radios<Value extends string>({ legend, value, options, onChange }: { legend: string; value: Value; options: readonly (Option<Value> & { note?: string })[]; onChange: (value: Value) => void }) {
  const name = useId();
  return (
    <fieldset className="form-set">
      <legend className="form-name">{legend}</legend>
      <div data-user-content="">
        {options.map((option) => (
          <label key={option.value} className="check">
            <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} />
            <span>
              {option.label}
              {option.note ? <small>{option.note}</small> : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** One of a few with short names, side by side. Below them stands what the chosen one is good for. */
export function Segments<Value extends string>({ legend, value, options, onChange }: { legend: string; value: Value; options: readonly (Option<Value> & { note: string })[]; onChange: (value: Value) => void }) {
  const name = useId();
  return (
    <fieldset className="form-set">
      <legend className="form-name">{legend}</legend>
      <div className="segments" data-user-content="">
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      <p className="segments-note" data-user-content="">
        {options.find((option) => option.value === value)?.note}
      </p>
    </fieldset>
  );
}

export function Check({ checked, onChange, children, note }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode; note?: string }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {children}
        {note ? <small>{note}</small> : null}
      </span>
    </label>
  );
}

type TextProps = { label: string; value: string; onChange: (value: string) => void; note?: string; fault?: string; placeholder?: string; inputMode?: "tel" | "numeric" | "decimal"; /** Stands behind the field and cannot be changed. */ ending?: string; /** The value is a day, written as 2026-12-31. */ day?: boolean };
export function TextLine({ label, value, onChange, note, fault, placeholder, inputMode, ending, day }: TextProps) {
  const id = useId();
  const more = fault || note;
  return (
    <div className="form-line">
      <label className="form-name" htmlFor={id}>
        {label}
      </label>
      <span className="field-line" data-user-content="">
        <input id={id} type={day ? "date" : "text"} className="field" value={value} placeholder={placeholder} inputMode={inputMode} autoComplete="off" spellCheck={false} dir="auto" aria-invalid={fault ? true : undefined} aria-describedby={more ? `${id}-more` : undefined} onChange={(event) => onChange(event.target.value)} />
        {ending ? <span className="field-end">{ending}</span> : null}
      </span>
      {more ? (
        <small id={`${id}-more`} className={fault ? "form-fault" : undefined}>
          {more}
        </small>
      ) : null}
    </div>
  );
}

/** A name with the sign of what its column holds. */
export function ColumnName({ name, kind }: { name: string; kind?: ColumnKind }) {
  return (
    <span className="column-name" data-user-content="">
      {kind ? <KindIcon kind={kind} /> : null}
      <span dir="auto">{name}</span>
    </span>
  );
}

export function ColumnChoice({ label, columns, value, onChange }: { label: string; columns: readonly Column[]; value: string; onChange: (id: string) => void }) {
  return <Choice label={label} value={value} options={columns.map(({ id, name }) => ({ value: id, label: name }))} onChange={onChange} />;
}

type PickProps = { legend: string; columns: readonly Column[]; kinds: ReadonlyMap<string, ColumnKind>; value: Columns; onChange: (columns: Columns) => void; /** Offers all of them with one tick, which also covers columns of the next file. */ all?: boolean; /** The kind of column the tool is made for. The others wait behind a button. */ likely?: ColumnKind };
export function ColumnPicks({ legend, columns, kinds, value, onChange, all = false, likely }: PickProps) {
  const chosen = new Set(value === "all" ? columns.map(({ id }) => id) : value);
  // A column that loses its tick stays in the list.
  const [before] = useState(chosen);
  const [whole, setWhole] = useState(false);
  const near = likely ? columns.filter(({ id }) => kinds.get(id) === likely || chosen.has(id) || before.has(id)) : [];
  const folds = near.length > 0 && near.length < columns.length;
  const shown = folds && !whole ? near : columns;
  return (
    <fieldset className="form-set">
      <legend className="form-name">{legend}</legend>
      {all ? (
        <Check checked={value === "all"} onChange={(checked) => onChange(checked ? "all" : [])}>
          All columns
        </Check>
      ) : null}
      {value === "all" && all ? null : (
        <ul className="pick-list">
          {shown.map(({ id, name }) => (
            <li key={id}>
              <label className="check">
                <input type="checkbox" checked={chosen.has(id)} onChange={(event) => onChange(columns.filter((column) => (column.id === id ? event.target.checked : chosen.has(column.id))).map((column) => column.id))} />
                <ColumnName name={name} kind={kinds.get(id)} />
              </label>
            </li>
          ))}
        </ul>
      )}
      {folds ? (
        <button type="button" className="text-button" aria-expanded={whole} onClick={() => setWhole(!whole)}>
          {whole ? "Show fewer columns" : "Show all columns"}
        </button>
      ) : null}
    </fieldset>
  );
}
