"use client";
import { type ReactNode, useDeferredValue, useId, useMemo, useState } from "react";
import { Ring, Spaced } from "@/components/marks";
import { CareSymbol, type SymbolName } from "@/components/symbols";
import { fillerWords } from "@/engine/fillers";
import { asMerge } from "@/engine/findings";
import { numberDefaults } from "@/engine/numbers";
import { phoneDefaults } from "@/engine/phones";
import { similarGroups } from "@/engine/similar";
import { type Job, run } from "@/engine/steps";
import { countValues, tableOf } from "@/engine/table";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

type Dirt = {
  symbol: SymbolName;
  name: string;
  about: string;
  /** What stands in the cells before the wash, one cell a line. */
  cells: string;
  job: (cells: readonly string[]) => Job;
};
const all = "all" as const;
const guide: readonly Dirt[] = [
  { symbol: "spaces", name: "Stray spaces", about: "In front, behind, doubled in the middle, and the ones nobody can see.", cells: "  Otto   Blume ", job: () => ({ kind: "spaces", columns: all, repeated: true, breaks: true, invisible: true }) },
  { symbol: "letters", name: "Garbled letters", about: "Accents that went through the wrong encoding. They come back whole.", cells: "Hugo LÃ³pez, MÃ¼nchen", job: () => ({ kind: "letters", columns: all }) },
  { symbol: "similar", name: "Odd spellings", about: "One town written in three ways. The most careful spelling wins.", cells: "New York\nnew york\nNew-York", job: (cells) => ({ kind: "merge", column: "c0", groups: asMerge(similarGroups(countValues(cells))), loose: true }) },
  { symbol: "phones", name: "Phone numbers", about: "Any shape goes in, one shape comes out. A missing country code is only added when the rest of the column shows it.", cells: "+44 (0)20 7946-0102", job: () => ({ kind: "phones", columns: ["c0"], ...phoneDefaults, home: "44" }) },
  { symbol: "dates", name: "Mixed dates", about: "Day first or month first is worked out from the whole column. If it cannot be known, you are asked.", cells: "3 Feb 2026\n02/27/2026", job: () => ({ kind: "dates", columns: ["c0"], order: "auto", format: "iso", language: "en", keepTime: true }) },
  { symbol: "numbers", name: "Mixed numbers", about: "Points, commas, spaces and currency signs turn into numbers that can be added up.", cells: "1.234,50 €\n1 200,75", job: () => ({ kind: "numbers", columns: ["c0"], ...numberDefaults }) },
  { symbol: "fillers", name: "Words for nothing", about: "N/A, null, a lonely dash. An empty cell says it better.", cells: "n/a\n--\n12", job: () => ({ kind: "fillers", columns: all, words: fillerWords }) },
  { symbol: "case", name: "Shouting and mumbling", about: "All capitals or none. Names keep their McAdam and O’Brien.", cells: "WREN ABERNATHY\no'brien", job: () => ({ kind: "case", columns: all, mode: "title", onlyFlat: true }) },
  { symbol: "doubles", name: "Duplicate rows", about: "The same row twice, even if one of them has other capitals or spaces.", cells: "Nell Fairweather\nnell  fairweather\nBea Okafor", job: () => ({ kind: "doubles", columns: all, ignoreCase: true, ignoreSpaces: true, keep: "first" }) },
];

type Line = { text: string; state: "same" | "clean" | "gone" };
/** Washes the lines the same way as the cells of a column. */
function clean(text: string, job: Dirt["job"]): Line[] {
  const cells = text.split("\n");
  const table = tableOf([""], cells.map((cell) => [cell]));
  const done = run(table, { id: "guide", ...job(cells) });
  const at = new Map(done.table.rows.map((id, row) => [id, row]));
  return table.rows.map((id, row) => {
    const place = at.get(id);
    if (place === undefined) return { text: cells[row], state: "gone" };
    const after = done.table.cells[0][place];
    return { text: after, state: after === cells[row] ? "same" : "clean" };
  });
}

function Entry({ dirt, seed, children }: { dirt: Dirt; seed: number; children: ReactNode }) {
  useLocale();
  const id = useId();
  const [text, setText] = useState(dirt.cells);
  const washed = useDeferredValue(text);
  const lines = useMemo(() => clean(washed, dirt.job), [washed, dirt]);
  const rows = text.split("\n").length;
  return (
    <li className="guide-row">
      <CareSymbol name={dirt.symbol} size={52} />
      <div className="guide-words">
        <h3>{dirt.name}</h3>
        {children}
      </div>
      <div className="guide-before">
        <label className="hidden-text" htmlFor={id}>
          {t("Before: {name}", { name: t(dirt.name) })}
        </label>
        <Ring seed={seed} tone={dirt.symbol === "letters" || dirt.symbol === "doubles" ? "red" : "ochre"} />
        <div className="guide-cell" data-user-content="">
          {/* The text under the field shows the extra spaces as dots; the field lies over it. */}
          <pre aria-hidden="true">
            <Spaced text={text} />
            {"\n"}
          </pre>
          <textarea id={id} dir="auto" rows={rows} spellCheck={false} autoComplete="off" value={text} maxLength={400} onChange={(event) => setText(event.target.value)} />
        </div>
      </div>
      <output className="guide-after" htmlFor={id} aria-label={t("After: {name}", { name: t(dirt.name) })} data-user-content="" dir="auto">
        {lines.map((line, index) => (
          <span key={index} data-state={line.state}>
            {line.text.trim() === "" ? <em>{t("empty")}</em> : line.state === "gone" ? <s>{line.text}</s> : line.text}
          </span>
        ))}
      </output>
    </li>
  );
}

/** Every kind of dirt with a cell to try it on. */
export function StainGuide() {
  return (
    <section className="guide">
      <div className="guide-in">
        <div className="guide-title">
          <h2>The stain guide</h2>
          <p>You can type into every cell with a ring. The one next to it shows what the app would make of it.</p>
        </div>
        <ul className="guide-list">
          {guide.map((dirt, index) => (
            <Entry key={dirt.name} dirt={dirt} seed={index * 2 + 1}>
              <p>{dirt.about}</p>
            </Entry>
          ))}
        </ul>
      </div>
    </section>
  );
}
