"use client";
import { Creases, Foam, Ring, Spaced } from "@/components/marks";
import { Peg } from "@/components/line-parts";
import { vars } from "@/lib/vars";
import { type Demo, type DemoCell, type DemoRow, type DemoStep, demoSteps, lastChange, pending } from "./demo";
import { looks } from "./step-names";

/** How wide the columns are, compared with each other. */
const weights = [1.52, 1.1, 1.5, 1.24, 1, 0.76];
const whole = weights.reduce((sum, weight) => sum + weight, 0);
/** Where the pegs are, from 0 to 1. */
const points = weights.reduce<number[]>((list, weight) => [...list, list[list.length - 1] + weight / whole], [0]);
/** A line with washing on it hangs through: 1.2 % of its length in the middle. */
const sag = 0.012;
const heightAt = (place: number) => 4 * sag * place * (1 - place) * 100;
const slopeOf = (at: number) => 4 * sag * (1 - points[at] - points[at + 1]);
const spans = weights.map((_, at) => vars({ "--y": heightAt(points[at]).toFixed(4), "--slope": slopeOf(at).toFixed(5) }));
const columns = weights.map((weight) => `minmax(0, ${weight}fr)`).join(" ");
const numeric = new Set([4, 5]);

const howOf = (step: number) => looks[demoSteps[step - 1]].how;
/** Every crumpled cell lies a little differently, and the same way on every visit. */
const tiltOf = (row: number, column: number) => (((row * 53 + column * 31) % 11) - 5) * 0.62;

/** The place of each row on the cloth when a step starts. Rows that go in this very step are still there. */
function placesAt(rows: readonly DemoRow[], stage: number): number[] {
  let shown = 0;
  return rows.map(({ gone }) => (!gone || gone >= stage ? shown++ : shown));
}

type CellProps = { cell: DemoCell; row: number; place: number; column: number; stage: number; off: ReadonlySet<DemoStep>; fresh: readonly number[]; mark: "blank" | "double" | undefined; gone: boolean };

function Cell({ cell, row, place, column, stage, off, fresh, mark, gone }: CellProps) {
  const open = pending(cell.marks, stage, off);
  const last = lastChange(cell, stage);
  const wet = last > 0 && fresh.includes(last);
  const how = last ? howOf(last) : undefined;
  const crumpled = open.some((step) => howOf(step) === "iron");
  const stained = open.some((step) => howOf(step) === "foam");
  const wait = how === "iron" ? 60 + place * 84 : column * 80 + place * 34;
  const text = cell.texts[stage];
  const red = mark === "double" && column === 0;
  return (
    <div
      className="cell"
      data-gone={gone || undefined}
      data-mark={mark}
      data-wet={wet ? how : undefined}
      data-number={numeric.has(column) || undefined}
      style={vars({ "--wait": `${wait}ms`, "--was": `${tiltOf(row, column)}deg`, "--tilt": crumpled ? `${tiltOf(row, column)}deg` : "0deg" })}
    >
      {crumpled || (wet && how === "iron") ? (
        <span className="cell-creases" data-out={!crumpled || undefined}>
          <Creases net={column} row={row} />
        </span>
      ) : null}
      {stained || red || (wet && how === "foam") ? (
        <span className="cell-ring" data-out={!(stained || red) || undefined} style={vars({ "--shift": `${((row * 13) % 5) * 5 - 12}px`, "--size": String(0.92 + ((row * 7) % 4) * 0.09) })}>
          <Ring seed={row * 3 + column} tone={red || open.includes(1) || (wet && last === 1) ? "red" : "ochre"} />
        </span>
      ) : null}
      <span className="cell-text" key={wet ? last : 0}>
        <Spaced text={text} />
      </span>
      {wet ? (
        <span className="cell-old" key={`old-${last}`}>
          <Spaced text={cell.texts[last - 1]} />
        </span>
      ) : null}
      {wet && how === "foam" ? (
        <span className="cell-foam" key={`foam-${last}`}>
          <Foam />
        </span>
      ) : null}
    </div>
  );
}

/** The table on the line, one strip of linen for each column. What people cannot see is told by the table in `HangingTable`. */
export function Cloth({ demo, stage, off, fresh }: { demo: Demo; stage: number; off: ReadonlySet<DemoStep>; fresh: readonly number[] }) {
  const places = placesAt(demo.rows, stage);
  const ironing = stage > 0 && fresh.includes(stage) && !off.has(demoSteps[stage - 1]) && howOf(stage) === "iron" ? looks[demoSteps[stage - 1]].column : -1;
  return (
    <div className="cloth" aria-hidden="true" data-user-content="" dir="ltr">
      <span className="rope rope-before" data-point="0" />
      <span className="rope rope-after" data-point="6" />
      <div className="cloth-shadow" style={{ gridTemplateColumns: columns }}>
        {spans.map((style, at) => (
          <span key={at} className="span" data-span={at} style={style} />
        ))}
      </div>
      <div className="cloth-body" style={{ gridTemplateColumns: columns }}>
        {demo.headings.map((heading, column) => (
          <div key={heading} className="span strip" data-span={column} style={spans[column]}>
            <span className="rope" />
            <div className="strip-head" data-number={numeric.has(column) || undefined}>
              {heading}
            </div>
            {demo.rows.map((row, index) => (
              <Cell
                key={row.id}
                cell={row.cells[column]}
                row={index}
                place={places[index]}
                column={column}
                stage={stage}
                off={off}
                fresh={fresh}
                gone={row.gone > 0 && row.gone <= stage}
                mark={row.mark && (row.mark > stage || off.has(demoSteps[row.mark - 1])) ? (demoSteps[row.mark - 1] === "blankRows" ? "blank" : "double") : undefined}
              />
            ))}
            <div className="strip-hem" />
            {ironing === column ? <span className="strip-iron" key={stage} /> : null}
          </div>
        ))}
      </div>
      {points.map((place, at) => (
        <span key={place} className="cloth-peg" data-point={at} style={vars({ "--x": `${(place * 100).toFixed(3)}%`, "--y": heightAt(place).toFixed(4), "--turn": `${[-3, 2, -1.5, 3, -2.5, 1.5, -2][at]}deg` })}>
          <Peg />
        </span>
      ))}
    </div>
  );
}

/** The same table for those who listen to it. */
export function HangingTable({ demo, stage }: { demo: Demo; stage: number }) {
  return (
    <div className="hidden-text">
      <table>
        <caption>The table on the washing line</caption>
        <thead data-user-content="">
          <tr>
            {demo.headings.map((heading) => (
              <th key={heading} scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody data-user-content="">
          {demo.rows
            .filter(({ gone }) => !gone || gone > stage)
            .map(({ id, cells }) => (
              <tr key={id}>
                {cells.map(({ texts }, column) => (
                  <td key={column}>{texts[stage]}</td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
