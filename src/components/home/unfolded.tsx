"use client";
import { useMemo, useRef, useState } from "react";
import { Spaced } from "@/components/marks";
import { FilledRibbon, Histogram, ValueBars } from "@/components/profile/charts";
import { KindIcon, kindName } from "@/components/profile/kinds";
import { type Profile, profileOf } from "@/engine/profile";
import { societyTable } from "@/engine/sample";
import { isBlank } from "@/engine/table";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { amount, share } from "@/lib/figures";
import { vars } from "@/lib/vars";
import { useLocale } from "@/use-locale";
import { type WashedSociety, washSociety } from "./home-machine";

const names = ["Member", "Town", "Phone", "Joined", "Odd socks", "Dues", "Email"];

type Shown = { profile: Profile; cells: readonly string[]; filled: readonly number[] };

const show = (profile: Profile, cells: readonly string[]): Shown => ({ profile, cells: cells.slice(0, 10), filled: cells.map((value) => (isBlank(value) ? 0 : 1)) });
/** The column as it is in the file. */
function before(name: string): Shown {
  const table = societyTable();
  const cells = table.cells[table.columns.findIndex((column) => column.name === name)];
  return show(profileOf(cells, name), cells);
}
function after(name: string, washed: WashedSociety): Shown | null {
  const place = washed.columns.findIndex((column) => column.name === name);
  return place < 0 ? null : show(washed.profiles[place], washed.rows.map(({ cells }) => cells[place]));
}

/** A towel folded open: the column, how full it is, how its values are spread and in how many ways they are written. */
export function Unfolded() {
  useLocale();
  const [name, setName] = useState("Town");
  const [clean, setClean] = useState(false);
  const [washed, setWashed] = useState<WashedSociety | null>(null);
  const [busy, setBusy] = useState(false);
  /** The towel lies open until somebody turns to another column. Then it folds open anew. */
  const [fresh, setFresh] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);
  const dirty = useMemo(() => before(name), [name]);
  const shown = (clean && washed && after(name, washed)) || dirty;
  const { profile } = shown;

  const pick = (one: string) => {
    setName(one);
    setFresh(true);
  };
  const wash = async () => {
    setFresh(true);
    if (washed) {
      setClean(true);
      return;
    }
    setBusy(true);
    try {
      setWashed(await washSociety());
      setClean(true);
    } catch {
      toast.error(t("The wash could not start. Reload the page and try again."));
    } finally {
      setBusy(false);
    }
  };
  const step = (by: number) => {
    const next = names[(names.indexOf(name) + by + names.length) % names.length];
    pick(next);
    tabs.current?.querySelector<HTMLElement>(`[data-name="${next}"]`)?.focus();
  };
  return (
    <section className="fold">
      <div className="fold-in">
        <div className="fold-words">
          <h2>Fold a column open</h2>
          <p>How full it is, what it holds, and in how many ways it is written. This is the whole list of the sock society: pick a column, then give it a wash.</p>
        </div>
        <div className="fold-choice">
          <div
            ref={tabs}
            className="fold-tabs"
            role="tablist"
            aria-label={t("Columns")}
            data-user-content=""
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              step((event.key === "ArrowRight") === (document.documentElement.dir !== "rtl") ? 1 : -1);
            }}
          >
            {names.map((one) => (
              <button key={one} type="button" role="tab" id={`fold-${one.replace(" ", "-")}`} data-name={one} aria-selected={one === name} aria-controls="fold-panel" tabIndex={one === name ? 0 : -1} onClick={() => pick(one)}>
                {one}
              </button>
            ))}
          </div>
          <div className="fold-switch" role="group" aria-label="Before or after the wash">
            <button type="button" aria-pressed={!clean} onClick={() => setClean(false)}>
              Before the wash
            </button>
            <button type="button" aria-pressed={clean} aria-busy={busy || undefined} onClick={() => void wash()}>
              {busy ? "Washing…" : "After the wash"}
            </button>
          </div>
        </div>
        <div className="towel" data-fresh={fresh || undefined} role="tabpanel" id="fold-panel" aria-labelledby={`fold-${name.replace(" ", "-")}`} key={`${name} ${shown === dirty}`}>
          <div className="towel-panel" style={vars({ "--i": 0 })}>
            <h3 className="towel-head" data-user-content="">
              <KindIcon kind={profile.kind} size={19} />
              {name}
            </h3>
            <ol className="towel-cells" data-user-content="" data-clean={shown !== dirty || undefined}>
              {shown.cells.map((cell, index) => (
                <li key={index}>
                  <Spaced text={cell} />
                </li>
              ))}
            </ol>
          </div>
          <div className="towel-panel" style={vars({ "--i": 1 })}>
            <h3>{kindName(profile.kind)}</h3>
            <dl className="towel-facts" data-user-content="">
              <div>
                <dt>{t("Filled")}</dt>
                <dd>
                  {t("{filled} of {rows}", { filled: amount(profile.filled), rows: amount(profile.rows) })} <span>{share(profile.filled, profile.rows)}</span>
                </dd>
              </div>
              <div>
                <dt>{t("Different values")}</dt>
                <dd>{amount(profile.distinct)}</dd>
              </div>
              {profile.kind !== "text" && profile.fits < profile.filled ? (
                <div>
                  <dt>{t("Do not fit in")}</dt>
                  <dd>{amount(profile.filled - profile.fits)}</dd>
                </div>
              ) : null}
            </dl>
            <FilledRibbon filled={shown.filled} />
            <p className="towel-note">One thread for each row. A gap is an empty cell.</p>
          </div>
          <div className="towel-panel" style={vars({ "--i": 2 })}>
            <h3>{profile.chart === "values" ? "Most frequent" : profile.kind === "date" ? "Over time" : "Spread"}</h3>
            {profile.chart === "values" ? (
              <ValueBars rows={profile.bars.slice(0, 8).map(({ from, count }) => ({ key: from, label: from, count }))} rest={profile.filled - profile.bars.slice(0, 8).reduce((sum, { count }) => sum + count, 0)} restValues={Math.max(0, profile.distinct - 8)} />
            ) : (
              <Histogram profile={profile} />
            )}
          </div>
          <div className="towel-panel" style={vars({ "--i": 3 })}>
            <h3 data-user-content="">{plural(profile.shapeCount, "Written in {count} way", "Written in {count} ways")}</h3>
            <ValueBars rows={profile.shapes.slice(0, 8).map(({ shape, example, count }) => ({ key: shape, label: example.trim(), count }))} rest={profile.shapeCount > 8 ? profile.filled - profile.shapes.slice(0, 8).reduce((sum, { count }) => sum + count, 0) : 0} restValues={Math.max(0, profile.shapeCount - 8)} />
            <p className="towel-note">One example for each way, and how many cells look like it.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
