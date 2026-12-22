"use client";
import { Check } from "lucide-react";
import { CareSymbol } from "@/components/symbols";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { type Demo, type DemoStep, demoSteps } from "./demo";
import type { LineState } from "./line-state";
import { looks } from "./step-names";

export const countOf = ({ count, unit }: Demo["counts"][number]): string => (unit === "rows" ? plural(count, "{count} row", "{count} rows") : plural(count, "{count} cell", "{count} cells"));

/** The label in the seam: what the wash does, how much it takes out, and a switch for each step. */
export function CareLabel({ demo, state, onSwitch, onPlay }: { demo: Demo; state: LineState; onSwitch: (step: DemoStep) => void; onPlay: () => void }) {
  useLocale();
  const isOff = (index: number) => state.off.includes(demoSteps[index]);
  const total = (wanted: (index: number) => boolean) => demo.counts.reduce((sum, { count }, index) => sum + (wanted(index) ? count : 0), 0);
  const left = total((index) => index >= state.stage && !isOff(index));
  const stay = total(isOff);
  return (
    <section className="care-label" data-point="6" aria-label="Wash programme">
      <h2>Wash programme</h2>
      <ul>
        {demoSteps.map((step, index) => {
          const off = isOff(index);
          const done = !off && index < state.stage;
          return (
            <li key={step} data-now={(!off && state.stage === index + 1 && state.fresh.includes(index + 1)) || undefined} data-done={done || undefined}>
              <button type="button" role="switch" aria-checked={!off} onClick={() => onSwitch(step)}>
                <CareSymbol name={looks[step].symbol} off={off} size={30} />
                <span className="care-name">{looks[step].name}</span>
                <span className="care-count" data-user-content="">
                  {off ? t("stays in") : countOf(demo.counts[index])}
                </span>
                {done ? <Check size={17} strokeWidth={3} aria-hidden="true" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="care-foot">
        <p className="care-left" data-clean={!left || undefined} data-user-content="">
          {left ? plural(left, "{count} stain left", "{count} stains left") : stay ? plural(stay, "{count} stain stays in", "{count} stains stay in") : t("All clean")}
        </p>
        {state.stage > 0 && !state.playing ? (
          <button type="button" className="text-button" onClick={onPlay}>
            {state.stage === demoSteps.length ? "Wash it again" : "Wash the rest"}
          </button>
        ) : null}
      </div>
    </section>
  );
}
