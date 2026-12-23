"use client";
/** Options of the tools that work on whole rows. */
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useState } from "react";
import { testNames } from "@/components/steps/words";
import type { FilterTest } from "@/engine/steps";
import { t } from "@/i18n";
import { amount } from "@/lib/figures";
import { stageKey, useAnswer } from "../use-answer";
import { Shown } from "./cell-forms";
import { Check, Choice, ColumnChoice, ColumnPicks, Radios, TextLine } from "./fields";
import type { FormProps } from "./form-props";
import { everyDay, Left } from "./left-alone";
import { byDay, byNumber, withoutValue } from "./start-job";

export function DoublesForm({ desk, job, set }: FormProps<"doubles">) {
  return (
    <>
      <ColumnPicks legend="Compare these columns" columns={desk.columns} kinds={desk.kinds} value={job.columns} onChange={(columns) => set({ ...job, columns })} all />
      <div className="form-set">
        <Check checked={job.ignoreCase} onChange={(ignoreCase) => set({ ...job, ignoreCase })} note="“ANN@MAIL.COM” and “ann@mail.com” count as the same value.">
          Ignore letter case
        </Check>
        <Check checked={job.ignoreSpaces} onChange={(ignoreSpaces) => set({ ...job, ignoreSpaces })} note="“ Ann ” and “Ann” count as the same value.">
          Ignore extra spaces
        </Check>
      </div>
      <Radios
        legend="Which one stays"
        value={job.keep}
        onChange={(keep) => set({ ...job, keep })}
        options={[
          { value: "first", label: t("The first one") },
          { value: "last", label: t("The last one") },
          { value: "fullest", label: t("The one with the most filled cells") },
        ]}
      />
    </>
  );
}

export function FilterForm({ desk, job, set }: FormProps<"filter">) {
  const days = byDay.includes(job.test);
  const numbers = byNumber.includes(job.test);
  /** A number stays when a text is compared, but a day is written in its own way. */
  const change = (test: FilterTest) => set({ ...job, test, value: byDay.includes(test) === days ? job.value : "" });
  return (
    <>
      <div className="form-pairs">
        <ColumnChoice label="Column" columns={desk.columns} value={job.column} onChange={(column) => set({ ...job, column, values: [] })} />
        <Choice label="Condition" value={job.test} options={(Object.keys(testNames) as FilterTest[]).map((test) => ({ value: test, label: t(testNames[test]) }))} onChange={change} />
      </div>
      {job.test === "inList" ? (
        <ValueTicks key={job.column} desk={desk} job={job} set={set} />
      ) : withoutValue.includes(job.test) ? null : (
        <TextLine label={days ? t("Date") : t("Value to compare")} value={job.value} onChange={(value) => set({ ...job, value })} inputMode={numbers ? "decimal" : undefined} day={days} />
      )}
      <Left desk={desk} kind="doubts" title="These can be read in more than one way, so their rows stay">
        {days ? everyDay : undefined}
      </Left>
      <Left desk={desk} kind="unreadable" title={days ? "Could not be read as a date, so they do not match" : "Could not be read as a number, so they do not match"} />
      {job.test === "inList" || days || withoutValue.includes(job.test) || numbers ? null : (
        <Check checked={job.matchCase} onChange={(matchCase) => set({ ...job, matchCase })}>
          Match case
        </Check>
      )}
      <Radios
        legend="Rows"
        value={job.keep ? "keep" : "remove"}
        onChange={(what) => set({ ...job, keep: what === "keep" })}
        options={[
          { value: "keep", label: t("Keep matching rows") },
          { value: "remove", label: t("Remove matching rows") },
        ]}
      />
    </>
  );
}

/** The values of a column with a tick each, the most common first. */
function ValueTicks({ desk, job, set }: FormProps<"filter">) {
  const [search, setSearch] = useState("");
  const { value: answer, fresh } = useAnswer(`${stageKey(desk)} ${job.column} ${search}`, () => desk.source.machine.call("values", { column: job.column, search, at: desk.at }));
  const chosen = new Set(job.values);
  const listed = answer?.values ?? [];
  const pick = (values: readonly string[], on: boolean) => {
    const next = new Set(job.values);
    for (const value of values) {
      if (on) next.add(value);
      else next.delete(value);
    }
    set({ ...job, values: [...next] });
  };
  return (
    <fieldset className="form-set">
      <legend className="form-name">Values</legend>
      <input type="search" className="field" aria-label="Search values" placeholder="Search values" value={search} onChange={(event) => setSearch(event.target.value)} />
      <div className="tick-all">
        <button type="button" className="text-button" onClick={() => pick(listed.map(([value]) => value), true)}>
          Select all
        </button>
        <button type="button" className="text-button" onClick={() => set({ ...job, values: [] })} disabled={!job.values.length}>
          Clear
        </button>
        <span data-user-content="">{t("{selected} of {total} selected", { selected: amount(job.values.length), total: amount(Math.max(answer?.all ?? 0, job.values.length)) })}</span>
      </div>
      <ul className="value-ticks" data-user-content="" data-old={!fresh || undefined}>
        {listed.map(([value, count]) => (
          <li key={value}>
            <label className="check">
              <input type="checkbox" checked={chosen.has(value)} onChange={(event) => pick([value], event.target.checked)} />
              <span dir="auto">
                <Shown value={value} />
              </span>
              <span className="value-count">{amount(count)}</span>
            </label>
          </li>
        ))}
      </ul>
      {answer && !listed.length ? <p className="side-note">No values match.</p> : null}
      {answer && answer.all > listed.length ? <p className="side-note">Showing the 500 most common values. Use search to find others.</p> : null}
    </fieldset>
  );
}

export function SortForm({ desk, job, set }: FormProps<"sort">) {
  const used = new Set(job.by.map(({ column }) => column));
  const free = desk.columns.find(({ id }) => !used.has(id));
  return (
    <>
      <ol className="sort-keys">
        {job.by.map((key, index) => {
          const change = (more: Partial<typeof key>) => set({ ...job, by: job.by.map((one, place) => (place === index ? { ...one, ...more } : one)) });
          return (
            <li key={key.column}>
              <ColumnChoice label={index ? "Then by" : "Sort by"} columns={desk.columns.filter(({ id }) => id === key.column || !used.has(id))} value={key.column} onChange={(column) => change({ column })} />
              <div className="sort-way" role="group" aria-label="Order">
                <button type="button" aria-pressed={!key.down} onClick={() => change({ down: false })}>
                  <ArrowUp size={17} aria-hidden="true" />
                  Ascending (A → Z, 0 → 9)
                </button>
                <button type="button" aria-pressed={key.down} onClick={() => change({ down: true })}>
                  <ArrowDown size={17} aria-hidden="true" />
                  Descending (Z → A, 9 → 0)
                </button>
              </div>
              {job.by.length > 1 ? (
                <button type="button" className="icon-button" aria-label="Remove this column" title="Remove this column" onClick={() => set({ ...job, by: job.by.filter((_, place) => place !== index) })}>
                  <X size={17} aria-hidden="true" />
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>
      {free && job.by.length < 5 ? (
        <button type="button" className="text-button" onClick={() => set({ ...job, by: [...job.by, { column: free.id, down: false }] })}>
          <Plus size={17} aria-hidden="true" />
          Sort by another column as well
        </button>
      ) : null}
      <Left desk={desk} kind="doubts" title="These can be read in more than one way, so check where they stand">
        {(doubt) => (doubt.days ? everyDay(doubt) : "")}
      </Left>
      <p className="side-note">Numbers sort by value, dates by day, and text naturally: item 2 before item 10. Empty cells go last.</p>
    </>
  );
}
