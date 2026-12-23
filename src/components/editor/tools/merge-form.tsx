"use client";
/** Different spellings of the same thing: tick the ones that belong together and choose the right one. */
import type { JobOf } from "@/engine/steps";
import { type Group, sureKey } from "@/engine/similar";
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
/** What a tick on the whole group means: the sure ones, or all of them when there are none. */
const usual = (group: Group): Chosen => suggestion(group, !suggestion(group).from.length);
/** Adds the spellings that only differ from a chosen one in capitals, spaces or punctuation. */
const withKin = ({ spellings }: Group, chosen: Chosen): Chosen => {
  const keys = new Set([chosen.to, ...chosen.from].map(sureKey));
  return { ...chosen, from: [...new Set([...chosen.from, ...spellings.map(({ value }) => value).filter((value) => keys.has(sureKey(value)))])].filter((value) => value !== chosen.to) };
};

export function MergeForm({ desk, job, set }: FormProps<"merge">) {
  const { value: groups, fresh } = useAnswer(`${stageKey(desk)} ${job.column}`, () => desk.source.machine.call("similar", { column: job.column, at: desk.at }));
  const change = (group: Group, next: Chosen | null, loose = job.loose) => {
    const old = chosenFor(group, job.groups);
    const rest = job.groups.filter((one) => one !== old);
    set({ ...job, loose, groups: next?.from.length ? [...rest, loose ? withKin(group, next) : next] : rest });
  };
  const tick = (group: Group, to: string, value: string, on: boolean) => {
    const from = (chosenFor(group, job.groups)?.from ?? []).filter((one) => one !== value);
    if (on) return change(group, { to, from: [...from, value] });
    // A spelling can only stay behind when the rule that would take it along is switched off.
    change(group, { to, from }, job.loose && ![to, ...from].some((one) => sureKey(one) === sureKey(value)));
  };
  const setLoose = (loose: boolean) =>
    set({
      ...job,
      loose,
      groups: loose ? job.groups.map((one) => {
        const group = groups?.find((other) => chosenFor(other, [one]));
        return group ? withKin(group, one) : one;
      }) : job.groups,
    });
  const pickColumn = (column: string) => {
    set({ ...job, column, groups: [] });
    // The spellings that are only told apart by capitals, spaces and the like can be suggested at once.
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
                  <input type="checkbox" checked={Boolean(chosen)} onChange={(event) => change(group, event.target.checked ? usual(group) : null)} aria-label={t("Merge into {name}", { name: to })} />
                </label>
                <input className="field" value={to} dir="auto" spellCheck={false} aria-label={t("Spelling that stays")} onChange={(event) => change(group, { to: event.target.value, from: (chosen ?? usual(group)).from.concat(known && !(chosen?.from ?? []).includes(to) ? [to] : []).filter((value) => value !== event.target.value) })} />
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
                          onChange={(event) => tick(group, to, value, event.target.checked)}
                        />
                        <span dir="auto">
                          <Shown value={value} />
                        </span>
                        <span className="value-count">{amount(count)}</span>
                      </label>
                      <button type="button" className="text-button" aria-label={`${t("Use this")}: ${value}`} onClick={() => change(group, { to: value, from: [...(chosen ?? usual(group)).from.filter((one) => one !== value), ...(known ? [to] : [])] })}>
                        {t("Use this")}
                      </button>
                    </li>
                  ))}
              </ul>
            </li>
          );
        })}
      </ul>
      <Check checked={job.loose} onChange={setLoose} note="Useful for the next file, which may have others.">
        Also merge spellings that only differ in capitals, spaces or punctuation
      </Check>
    </>
  );
}
