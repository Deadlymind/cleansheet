"use client";
import { BookmarkPlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { countText, describe, stepLooks } from "@/components/steps/words";
import { CareSymbol } from "@/components/symbols";
import { fitProgramme, type Programme } from "@/engine/programme";
import type { Step } from "@/engine/steps";
import { plural, t } from "@/i18n";
import { amount, counted } from "@/lib/figures";
import { onProgrammes, savedProgrammes } from "@/lib/programmes";
import { vars } from "@/lib/vars";
import { useLocale } from "@/use-locale";
import { FindingsList } from "./findings-list";
import { PanelHead } from "./panel";
import { isTool } from "./tools/start-job";
import type { Desk } from "./use-desk";

export function useProgrammes(): readonly Programme[] {
  const [saved, setSaved] = useState<readonly Programme[]>([]);
  useEffect(() => {
    let current = true;
    const look = () => void savedProgrammes().then((list) => current && setSaved(list));
    look();
    const stop = onProgrammes(look);
    return () => {
      current = false;
      stop();
    };
  }, []);
  return saved;
}

/** The care label of the table: what it still needs, and what has been done. */
export function ProgrammePanel({ desk }: { desk: Desk }) {
  useLocale();
  const { report, seen, steps, shown } = desk;
  const saved = useProgrammes();
  const body = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const count = useRef(steps.length);
  // A step that was just added should not have to be looked for. After a whole wash, what is left counts more.
  useEffect(() => {
    if (steps.length > count.current + 1) body.current?.scrollTo({ top: 0 });
    else if (steps.length > count.current) list.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
    count.current = steps.length;
  }, [steps.length]);

  const findings = report?.findings ?? [];
  const stains = findings.reduce((sum, finding) => sum + finding.count, 0);
  const ticked = findings.some(desk.isTicked);
  const looking = !report || seen.looked < 1;
  const fitting = report && !steps.length ? saved.filter((one) => one.columns.length > 0 && !fitProgramme(one, { columns: report.columns }).missing.length).slice(0, 2) : [];
  return (
    <>
      <PanelHead desk={desk} title={t("Wash programme")} take={desk.panel !== null} />
      <div ref={body} className="side-body">
        <p className="stains" data-clean={(report && !stains) || undefined} data-user-content="" aria-live="polite">
          {report ? (stains ? counted(stains, "{count} stain left", "{count} stains left") : t("All clean")) : t("Looking for stains…")}
        </p>
        <div className="looking" data-on={looking || undefined} style={vars({ "--share": seen.looked })} aria-hidden="true" />
        {fitting.map((programme) => (
          <div key={programme.id} className="fitting">
            <p data-user-content="">{t("Your programme “{name}” fits this file.", { name: programme.name })}</p>
            <button type="button" className="small-button" onClick={() => desk.runProgramme(programme)}>
              Run it
            </button>
          </div>
        ))}
        {stains && steps.length && !ticked ? <p className="side-note">A wash never guesses. What is left is for you to decide.</p> : null}
        {findings.length ? <FindingsList desk={desk} findings={findings} /> : null}
        {report && !stains && shown ? (
          <p className="side-note" data-user-content="">
            {steps.length
              ? t("{before} rows in, {after} out", { before: amount(shown.opened.rows), after: amount(shown.size.rows) })
              : t("Nothing here needs a wash. The tools above still sort, filter, split and join.")}
          </p>
        ) : null}
        {steps.length ? (
          <section className="done" aria-label={t("Steps done")}>
            <h3>Done</h3>
            <ol ref={list}>
              {steps.map((step, index) => (
                <Done key={step.id} desk={desk} step={step} index={index} />
              ))}
            </ol>
          </section>
        ) : null}
      </div>
      <div className="side-foot">
        {ticked ? (
          <button type="button" className="btn btn-main" onClick={desk.wash} disabled={desk.washing}>
            {desk.washing ? "Washing…" : "Wash this table"}
          </button>
        ) : null}
        <button type="button" className={ticked ? "text-button" : "btn"} onClick={() => desk.show({ kind: "programmes" })}>
          {ticked ? null : <BookmarkPlus size={19} aria-hidden="true" />}
          {steps.length ? "Save these steps" : "Programmes"}
        </button>
      </div>
    </>
  );
}

function Done({ desk, step, index }: { desk: Desk; step: Step; index: number }) {
  const outcome = desk.outcomeOf(step.id);
  const off = desk.isOff(step);
  const name = t(stepLooks[step.kind].name);
  const missing = outcome?.missing.length ? t("Not found: {names}", { names: outcome.missing.map(desk.nameAt(index)).join(", ") }) : null;
  const words = (
    <>
      <strong>{name}</strong>
      <small>{describe(step, desk.nameAt(index))}</small>
      {missing ? <small className="done-missing">{missing}</small> : null}
    </>
  );
  return (
    <li data-off={off || undefined} data-user-content="">
      <button type="button" role="switch" aria-checked={!off} className="done-switch" aria-label={name} title={off ? t("Switch on") : t("Switch off")} onClick={() => desk.toggle(step.id)}>
        <CareSymbol name={stepLooks[step.kind].symbol} off={off} size={27} />
      </button>
      {isTool(step.kind) ? (
        <button type="button" className="done-name" onClick={() => desk.changeStep(step)} title={t("Change this step")}>
          {words}
        </button>
      ) : (
        <span className="done-name">{words}</span>
      )}
      <span className="done-count">{off ? t("off") : outcome ? countText(outcome.changed, outcome.unit) : ""}</span>
      <button type="button" className="icon-button" aria-label={t("Remove {name}", { name })} title={t("Remove")} onClick={() => desk.remove(step.id)}>
        <X size={17} aria-hidden="true" />
      </button>
    </li>
  );
}

export const stepCount = (count: number): string => plural(count, "{count} step", "{count} steps");
