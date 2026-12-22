"use client";
/** Different spellings of the same thing: tick the ones that belong together and choose the right one. */
import type { JobOf } from "@/engine/steps";
import type { Group } from "@/engine/similar";
import { t } from "@/i18n";
import { amount, counted } from "@/lib/figures";
import { stageKey, useAnswer } from "../use-answer";
import { Shown } from "./cell-forms";
import { Check, ColumnChoice } from "./fields";
import type { FormProps } from "./form-props";

type Chosen = JobOf<"merge">["groups"][number];
/** What was chosen for a group: the group of the job that shares a spelling with it. */
const chosenFor = ({ spellings }: Group, groups: readonly Chosen[]): Chosen | undefined => {
  const values = new Set(spellings.map(({ value }) => value));
  return groups.find(({ to, from }) => values.has(to) || from.some((value) => values.has(value)));
};
const suggestion = ({ to, spellings }: Group, all = false): Chosen => ({ to, from: spellings.filter(({ value, sure }) => value !== to && (all || sure)).map(({ value }) => value) });

export function MergeForm({ desk, job, set }: FormProps<"merge">) {
  const { value: groups, fresh } = useAnswer(`${stageKey(desk)} ${job.column}`, () => desk.source.machine.call("similar", { column: job.column, at: desk.at }));
  const change = (group: Group, next: Chosen | null) => {
    const old = chosenFor(group, job.groups);
    const rest = job.groups.filter((one) => one !== old);
    set({ ...job, groups: next?.from.length ? [...rest, next] : rest });
  };
  const pickColumn = (column: string) => {
    set({ ...job, column, groups: [] });
    // The spellings that are only told apart by capitals, accents and the like can be suggested at once.
    void desk.source.machine.call("similar", { column, at: desk.at }).then(
      (found) => desk.setJob((now) => (now.kind === "merge" && now.column === column && !now.groups.length ? { ...now, groups: found.map((group) => suggestion(group)).filter(({ from }) => from.length) } : now)),
      () => undefined,
    );
  };
  const mostly = groups ? groups.slice(0, 200) : [];
  return (
    <>
      <ColumnChoice label="Column" columns={desk.columns} value={job.column} onChange={pickColumn} />
      <p className="form-story">Tick what means the same, and choose the spelling that stays.</p>
      {groups && !groups.length && fresh ? <p className="side-note">No two values in this column look alike.</p> : null}
      <ul className="merge-list" data-user-content="" data-old={!fresh || undefined}>
        {mostly.map((group) => {
          const chosen = chosenFor(group, job.groups);
          const to = chosen?.to ?? group.to;
          const known = group.spellings.some(({ value }) => value === to);
          const cells = group.spellings.reduce((sum, { value, count }) => sum + (value !== to && chosen?.from.includes(value) ? count : 0), 0);
          return (
            <li key={group.to} data-on={Boolean(chosen) || undefined}>
              <div className="merge-head">
                <label className="check">
                  <input type="checkbox" checked={Boolean(chosen)} onChange={(event) => change(group, event.target.checked ? suggestion(group, !suggestion(group).from.length) : null)} aria-label={t("Merge into {name}", { name: to })} />
                </label>
                <input className="field" value={to} dir="auto" spellCheck={false} aria-label={t("Spelling that stays")} onChange={(event) => change(group, { to: event.target.value, from: (chosen ?? suggestion(group, true)).from.concat(known && !(chosen?.from ?? []).includes(to) ? [to] : []).filter((value) => value !== event.target.value) })} />
                <span className="value-count">{chosen ? counted(cells, "{count} cell", "{count} cells") : ""}</span>
              </div>
              <ul>
                {group.spellings
                  .filter(({ value }) => value !== to)
                  .map(({ value, count, sure }) => (
                    <li key={value} data-sure={sure || undefined}>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={chosen?.from.includes(value) ?? false}
                          onChange={(event) => {
                            const from = (chosen?.from ?? []).filter((one) => one !== value);
                            change(group, { to, from: event.target.checked ? [...from, value] : from });
                          }}
                        />
                        <span dir="auto">
                          <Shown value={value} />
                        </span>
                        <span className="value-count">{amount(count)}</span>
                      </label>
                      <button type="button" className="text-button" aria-label={t("Use “{name}” for all of them", { name: value })} onClick={() => change(group, { to: value, from: [...(chosen?.from ?? suggestion(group, true).from).filter((one) => one !== value), ...(known ? [to] : [])] })}>
                        {t("Use this")}
                      </button>
                    </li>
                  ))}
              </ul>
            </li>
          );
        })}
      </ul>
      <Check checked={job.loose} onChange={(loose) => set({ ...job, loose })} note="Useful for the next file, which may have others.">
        Also merge spellings that only differ in capitals, accents or punctuation
      </Check>
    </>
  );
}
