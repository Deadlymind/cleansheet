"use client";
import { type PointerEvent, useState } from "react";
import type { Profile } from "@/engine/profile";
import { t } from "@/i18n";
import { amount } from "@/lib/figures";
import { vars } from "@/lib/vars";
import { useLocale } from "@/use-locale";
import { barName, cellCount, scaleEnds } from "./words";

/** How the values are spread over a scale. The line under it tells about the bar you point at, or the highest one. */
export function Histogram({ profile }: { profile: Profile }) {
  useLocale();
  const [pointed, setPointed] = useState<number | null>(null);
  const { bars } = profile;
  const highest = bars.reduce((best, { count }, index) => (count > bars[best].count ? index : best), 0);
  const most = Math.max(1, bars[highest]?.count ?? 1);
  const at = pointed !== null && pointed < bars.length ? pointed : highest;
  if (!bars.length) return null;
  const [low, high] = scaleEnds(profile);
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setPointed(Math.max(0, Math.min(bars.length - 1, Math.floor(((event.clientX - box.left) / box.width) * bars.length))));
  };
  return (
    <figure className="histogram" data-user-content="">
      <div className="histogram-bars" aria-hidden="true" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setPointed(null)}>
        {bars.map((bar, index) => (
          <span key={bar.from} data-at={index === at || undefined} style={vars({ "--share": bar.count / most })} />
        ))}
      </div>
      <div className="histogram-ends" aria-hidden="true">
        <span>{low}</span>
        <span>{high}</span>
      </div>
      <figcaption>
        <strong>{barName(profile, bars[at])}</strong> {cellCount(bars[at].count)}
      </figcaption>
      <ul className="hidden-text">
        {bars.map((bar) => (
          <li key={bar.from}>
            {barName(profile, bar)}: {cellCount(bar.count)}
          </li>
        ))}
      </ul>
    </figure>
  );
}

type Row = { label: string; count: number; key: string };
/** Values with a bar each, the most frequent first. */
export function ValueBars({ rows, rest = 0, restValues = 0 }: { rows: readonly Row[]; rest?: number; restValues?: number }) {
  useLocale();
  const most = Math.max(1, ...rows.map(({ count }) => count));
  return (
    <ul className="value-bars" data-user-content="">
      {rows.map(({ key, label, count }) => (
        <li key={key} style={vars({ "--share": count / most })}>
          <span className="value-name" dir="auto">
            {label}
          </span>
          <span className="value-count">{amount(count)}</span>
        </li>
      ))}
      {rest > 0 ? (
        <li className="value-rest">
          <span className="value-name">{t("{count} other values", { count: amount(restValues) })}</span>
          <span className="value-count">{amount(rest)}</span>
        </li>
      ) : null}
    </ul>
  );
}

/** One line for each row of the table, with a gap where the cell is blank. Long columns are drawn in slices. */
export function FilledRibbon({ filled }: { filled: readonly number[] }) {
  return (
    <div className="ribbon" aria-hidden="true">
      {filled.map((part, index) => (
        <span key={index} style={vars({ "--share": part })} />
      ))}
    </div>
  );
}
