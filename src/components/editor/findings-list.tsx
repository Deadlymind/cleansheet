"use client";
import { CareSymbol } from "@/components/symbols";
import type { Finding } from "@/engine/findings";
import type { Stain } from "@/machine/types";
import { t } from "@/i18n";
import { findingLooks, findingPlace, findingStory, toolOf } from "./finding-words";
import type { Desk } from "./use-desk";

const stainOf: Partial<Record<Finding["kind"], Stain>> = { strays: "stray", lost: "lost" };

/** What was found: a tick for the wash, the name to look closer, and a button to fix only this. */
export function FindingsList({ desk, findings, ticks = true }: { desk: Desk; findings: readonly Finding[]; ticks?: boolean }) {
  const nameOf = desk.nameAt(desk.steps.length);
  return (
    <ul className="found-list" data-user-content="">
      {findings.map((finding) => {
        const { id, kind, job, column } = finding;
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
              <button type="button" className="small-button" onClick={() => desk.fix(finding)} aria-label={`${t("Fix")}: ${name}`}>
                {t("Fix")}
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
