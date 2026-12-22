"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SmallCloth } from "@/components/small-cloth";
import { CareSymbol } from "@/components/symbols";
import { cellsCleaned } from "@/components/batch/queue";
import { branchFiles } from "@/engine/sample";
import { cornerOf } from "@/engine/table";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { monthlyProgramme } from "@/lib/society";
import type { Washed } from "@/machine/types";
import { useLocale } from "@/use-locale";
import { demoSteps } from "./demo";
import { homeMachine, washSociety } from "./home-machine";
import { looks } from "./step-names";

const files = branchFiles().map(({ name, table, text }) => ({ name, text, rows: table.rows.length, corner: cornerOf(table) }));

/** The same steps on five files that all have the same dirt and different habits. */
export function FiveFiles() {
  useLocale();
  const [done, setDone] = useState<readonly Washed[]>([]);
  const [busy, setBusy] = useState(false);
  const wash = async () => {
    setBusy(true);
    setDone([]);
    try {
      const programme = monthlyProgramme(await washSociety());
      for (const { name, text } of files) {
        const washed = await homeMachine.call("batch", { id: name, name, file: new Blob([text]), language: "en", columnName: "Column {index}", programme });
        setDone((list) => [...list, washed]);
        // One cloth after the other, so that the eye can follow.
        await new Promise((resolve) => setTimeout(resolve, 260));
      }
    } catch {
      toast.error(t("The wash could not start. Reload the page and try again."));
      setDone([]);
    } finally {
      setBusy(false);
    }
  };
  const all = done.length === files.length;
  return (
    <section className="five">
      <div className="five-words">
        <div>
          <h2>The same wash, next month</h2>
          <p>Save your steps as a programme and run it on the next file, or on all of them at once. These five branches each have their own headings, their own order and their own commas.</p>
        </div>
        <div className="five-start">
          <ul className="five-steps" aria-label="Steps of the programme">
            {demoSteps.map((step) => (
              <li key={step} title={looks[step].name}>
                <CareSymbol name={looks[step].symbol} size={34} />
                <span className="hidden-text">{looks[step].name}</span>
              </li>
            ))}
          </ul>
          <div className="five-buttons">
            <button type="button" className={all ? "btn" : "btn btn-main"} disabled={busy} onClick={() => void wash()}>
              {busy ? "Washing…" : all ? "Wash them again" : "Wash all five"}
            </button>
            {all ? (
              <Link className="btn btn-main" href="/batch/">
                Do this with your files
              </Link>
            ) : null}
          </div>
        </div>
      </div>
      <div className="five-line" tabIndex={0} role="group" aria-label="Files on the line">
        <span className="rope" aria-hidden="true" />
        {files.map(({ name, rows, corner }, index) => {
          const washed = done[index];
          return (
            <article key={name} className="five-file" data-clean={washed ? "" : undefined}>
              <SmallCloth corner={washed?.corner.after ?? corner} clean={Boolean(washed)} />
              <h3 translate="no">{name}</h3>
              <p data-user-content="">
                {washed ? (
                  <>
                    <Check size={17} strokeWidth={3} aria-hidden="true" />
                    {t("{before} rows in, {after} out", { before: washed.rows.before, after: washed.rows.after })}
                  </>
                ) : (
                  plural(rows, "{count} row", "{count} rows")
                )}
              </p>
              {washed ? <p data-user-content="">{plural(cellsCleaned(washed), "{count} cell cleaned", "{count} cells cleaned")}</p> : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
