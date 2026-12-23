"use client";
import { Spaced } from "@/components/marks";
import { CareSymbol } from "@/components/symbols";
import type { Finding, Sample } from "@/engine/findings";
import type { Stain } from "@/machine/types";
import { t } from "@/i18n";
import { findingLooks, findingPlace, findingStory, mayDiffer, toolOf } from "./finding-words";
import type { Desk } from "./use-desk";

const stainOf: Partial<Record<Finding["kind"], Stain>> = { strays: "stray", lost: "lost" };

/** A cell from the table with what becomes of it. One that only a person can mend stands alone. */
function Example({ before, after }: Sample) {
  return (
    <small className="found-example">
      <span dir="auto">
        <Spaced text={before.replace(/[\r\n]+/g, " ↵ ")} />
      </span>
      {after === before ? null : (
        <>
          {" → "}
          <b dir="auto">{after.trim() || t("(empty)")}</b>
        </>
      )}
    </small>
  );
}

/** What was found: a tick for the wash, the name to look closer, and a button to fix only this. */
export function FindingsList({ desk, findings, ticks = true }: { desk: Desk; findings: readonly Finding[]; ticks?: boolean }) {
  const nameOf = desk.nameAt(desk.steps.length);
  return (
    <ul className="found-list" data-user-content="">
      {findings.map((finding) => {
        const { id, kind, job, column, samples } = finding;
        const look = findingLooks[kind];
        const name = t(look.name);
        const stain = stainOf[kind];
        const story = findingStory(finding);
        const words = (
          <>
            <CareSymbol name={look.symbol} size={27} />
            <span>
              <strong>{name}</strong>
              <small>{findingPlace(finding, nameOf)}</small>
              {samples.length ? <Example {...samples[0]} /> : null}
              {story ? <small className="found-story">{story}</small> : null}
            </span>
          </>
        );
        return (
          <li key={id}>
            {ticks ? job ? <input type="checkbox" checked={desk.isTicked(finding)} onChange={(event) => desk.tick(finding, event.target.checked)} aria-label={t("Wash {name}", { name })} /> : <span className="found-blank" /> : null}
            {job && toolOf(finding) ? (
              <button type="button" className="found-name" onClick={() => desk.openWith(job)} title={t("Look closer")}>
                {words}
              </button>
            ) : (
              <div className="found-name">{words}</div>
            )}
            {job ? (
              <button type="button" className="small-button" onClick={() => (mayDiffer(finding) ? desk.openWith(job) : desk.fix(finding))} aria-label={`${mayDiffer(finding) ? t("Look closer") : t("Fix")}: ${name}`}>
                {mayDiffer(finding) ? t("Look") : t("Fix")}
              </button>
            ) : stain ? (
              <button type="button" className="small-button" onClick={() => desk.seek(stain, column)} aria-label={`${t("Show")}: ${name}`}>
                {t("Show")}
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
