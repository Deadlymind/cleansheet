"use client";
import { ArrowDownAZ, ArrowUpZA, Trash2 } from "lucide-react";
import { useState } from "react";
import { FilledRibbon, Histogram } from "@/components/profile/charts";
import { KindIcon, kindName } from "@/components/profile/kinds";
import { stepLooks } from "@/components/steps/words";
import { CareSymbol } from "@/components/symbols";
import { t } from "@/i18n";
import { amount, counted, share } from "@/lib/figures";
import { vars } from "@/lib/vars";
import { useLocale } from "@/use-locale";
import { FindingsList } from "./findings-list";
import { toolsFor } from "./grid-menus";
import { PanelHead } from "./panel";
import { TextLine } from "./tools/fields";
import type { Desk } from "./use-desk";

const manyShapes = 6;

/** Everything that is known about one column, and what can be done with it. */
export function ColumnPanel({ desk, id, quiet = false }: { desk: Desk; id: string; quiet?: boolean }) {
  useLocale();
  const { report } = desk;
  const name = desk.nameAt(desk.steps.length)(id);
  const place = report?.columns.findIndex((column) => column.id === id) ?? -1;
  const profile = report?.profiles[place];
  const findings = report?.findings.filter(({ column }) => column === id) ?? [];
  const tools = toolsFor(profile?.kind);
  // A click on a value opens the filter with it.
  const filter = (value: string) => desk.openWith({ kind: "filter", column: id, test: "inList", value: "", values: [value], matchCase: false, keep: true });
  const most = Math.max(1, ...(profile?.top.map(({ count }) => count) ?? [1]));
  const different = profile ? profile.distinct === profile.filled && profile.filled > 1 : false;
  return (
    <>
      <PanelHead desk={desk} title={name} icon={profile ? <KindIcon kind={profile.kind} size={24} /> : undefined} take={!quiet} />
      <div className="side-body">
        {profile ? (
          <>
            <dl className="facts" data-user-content="">
              <div>
                <dt>{t("Kind")}</dt>
                <dd>{t(kindName(profile.kind))}</dd>
              </div>
              <div>
                <dt>{t("Filled")}</dt>
                <dd>
                  {share(profile.filled, profile.rows)} <small>{t("{part} of {whole}", { part: amount(profile.filled), whole: amount(profile.rows) })}</small>
                </dd>
              </div>
              <div>
                <dt>{t("Different")}</dt>
                <dd>{amount(profile.distinct)}</dd>
              </div>
              {profile.kind === "number" && profile.open ? (
                <div>
                  <dt>{t("Sum")}</dt>
                  <dd>
                    <small>{counted(profile.open, "Not known: {count} number can be read in more than one way.", "Not known: {count} numbers can be read in more than one way.")}</small>
                  </dd>
                </div>
              ) : null}
              {profile.mean !== null && profile.sum !== null ? (
                <>
                  <div>
                    <dt>{t("Average")}</dt>
                    <dd>{amount(profile.mean)}</dd>
                  </div>
                  <div>
                    <dt>{t("Sum")}</dt>
                    <dd>{amount(profile.sum)}</dd>
                  </div>
                </>
              ) : null}
            </dl>
            <figure className="ribbon-figure">
              <FilledRibbon filled={profile.fill} />
              <figcaption>From the first row to the last. A gap is an empty cell.</figcaption>
            </figure>
            {findings.length ? <FindingsList desk={desk} findings={findings} ticks={false} /> : null}
            {profile.chart === "values" ? null : <Histogram profile={profile} />}
            {profile.top.length && !(different && profile.chart === "range") ? (
              <section>
                <h3>{different ? "Every value is different" : "The most common values"}</h3>
                <ul className="value-bars value-buttons" data-user-content="">
                  {profile.top.slice(0, different ? 5 : 12).map(({ value, count }) => (
                    <li key={value} style={vars({ "--share": different ? 0 : count / most })}>
                      <button type="button" onClick={() => filter(value)} title={t("Filter by this value")}>
                        <span className="value-name" dir="auto">
                          {value.trim() || t("(empty)")}
                        </span>
                        {different ? null : <span className="value-count">{amount(count)}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {profile.shapes.length > 1 && profile.kind !== "text" ? (
              <section>
                <h3 data-user-content="">{counted(profile.shapeCount, "Written in {count} way", "Written in {count} ways")}</h3>
                <ul className="shape-list" data-user-content="">
                  {profile.shapes.slice(0, manyShapes).map(({ shape, count, example }) => (
                    <li key={shape}>
                      <span dir="ltr">{example}</span>
                      <span className="value-count">{amount(count)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : (
          <p className="side-note">Looking at this column…</p>
        )}
        <Rename key={name} name={name} onRename={(next) => desk.renameColumn(id, next)} />
        <section>
          <h3>Do something with it</h3>
          <div className="tool-list">
            <button type="button" onClick={() => desk.add({ kind: "sort", by: [{ column: id, down: false }] }, name)}>
              <ArrowDownAZ size={20} aria-hidden="true" />
              Sort A → Z
            </button>
            <button type="button" onClick={() => desk.add({ kind: "sort", by: [{ column: id, down: true }] }, name)}>
              <ArrowUpZA size={20} aria-hidden="true" />
              Sort Z → A
            </button>
            {(["filter", ...tools] as const).map((kind) => (
              <button key={kind} type="button" onClick={() => desk.openTool(kind, id)}>
                <CareSymbol name={stepLooks[kind].symbol} size={24} />
                {stepLooks[kind].name}
              </button>
            ))}
            <button type="button" onClick={() => desk.dropColumns([id])}>
              <Trash2 size={20} aria-hidden="true" />
              Delete column
            </button>
          </div>
        </section>
      </div>
    </>
  );
}

function Rename({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [text, setText] = useState(name);
  return (
    <form
      className="rename"
      onSubmit={(event) => {
        event.preventDefault();
        onRename(text);
      }}
    >
      <TextLine label="Name" value={text} onChange={setText} fault={text.trim() ? undefined : "Column names cannot be empty."} />
      {text.trim() && text !== name ? (
        <button type="submit" className="small-button">
          Rename
        </button>
      ) : null}
    </form>
  );
}
