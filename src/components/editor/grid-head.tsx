"use client";
import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { memo, useEffect, useRef } from "react";
import { Peg } from "@/components/line-parts";
import { KindIcon, kindName } from "@/components/profile/kinds";
import type { Profile } from "@/engine/profile";
import { t } from "@/i18n";
import { amount, share } from "@/lib/figures";
import { vars } from "@/lib/vars";
import type { ShownColumn } from "@/machine/types";

function Bars({ profile }: { profile: Profile }) {
  const most = Math.max(1, ...profile.bars.map(({ count }) => count));
  return (
    <span className="grid-bars" aria-hidden="true">
      {profile.bars.map((bar) => (
        <span key={bar.from} style={vars({ "--share": bar.count / most })} />
      ))}
    </span>
  );
}

/** A heading that is being written. Enter keeps the new name, Escape the old one. */
function NameField({ name, label, onDone }: { name: string; label: string; onDone: (name: string | null, away: boolean) => void }) {
  const field = useRef<HTMLInputElement>(null);
  const over = useRef(false);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, []);
  const done = (value: string | null, away: boolean) => {
    if (over.current) return;
    over.current = true;
    onDone(value, away);
  };
  return (
    <input
      ref={field}
      className="grid-rename"
      defaultValue={name}
      aria-label={label}
      dir="auto"
      spellCheck={false}
      onBlur={(event) => done(event.currentTarget.value, true)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
        event.preventDefault();
        done(event.key === "Enter" ? event.currentTarget.value : null, false);
      }}
    />
  );
}

type HeadProps = {
  name: string;
  column: ShownColumn;
  place: number;
  width: number;
  lead: number;
  profile: Profile | undefined;
  /** Sorted by this column: up or down. */
  sorted: "up" | "down" | null;
  chosen: boolean;
  /** Set while the heading is being written. Null as an answer leaves it as it was. `away` is a click somewhere else. */
  onRename: ((name: string | null, away: boolean) => void) | null;
  /** The page's language, so that the texts are drawn anew when it changes. */
  language: string;
};
/** A heading on its peg. What a click on it does is found out by the grid, from `data-do`. */
export const GridHead = memo(function GridHead({ name, column, place, width, lead, profile, sorted, chosen, onRename }: HeadProps) {
  const full = !profile || profile.filled === profile.rows;
  return (
    <div
      role="columnheader"
      id={name}
      aria-colindex={place + 2}
      aria-sort={sorted === "up" ? "ascending" : sorted === "down" ? "descending" : undefined}
      aria-selected={chosen}
      className="grid-head"
      data-id={column.id}
      data-place={place}
      data-state={column.state}
      style={{ width, marginInlineStart: lead || undefined, ...vars({ "--c": place }) }}
    >
      <span className="grid-cloth" aria-hidden="true" />
      <button type="button" tabIndex={-1} className="grid-peg" data-do="peg" aria-label={t("Move {name}", { name: column.name })} title={t("Drag the peg to move the column")}>
        <Peg />
      </button>
      <div className="grid-signs">
        {profile ? (
          <span title={t(kindName(profile.kind))}>
            <KindIcon kind={profile.kind} size={17} />
          </span>
        ) : (
          <span />
        )}
        <button type="button" tabIndex={-1} className="grid-more" data-do="menu" aria-label={t("Column options for {name}", { name: column.name })}>
          <ChevronDown size={18} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
      {onRename ? (
        <NameField name={column.name} label={t("Name of column {index}", { index: place + 1 })} onDone={onRename} />
      ) : (
        <div className="grid-name">
          <span dir="auto" title={column.name}>
            {column.name}
          </span>
          {column.was && column.was !== column.name ? <del dir="auto">{column.was}</del> : null}
          {sorted === "up" ? <ArrowUp size={16} strokeWidth={2.8} aria-hidden="true" /> : null}
          {sorted === "down" ? <ArrowDown size={16} strokeWidth={2.8} aria-hidden="true" /> : null}
        </div>
      )}
      {profile ? <Bars profile={profile} /> : <span className="grid-bars" />}
      <div className="grid-facts">
        {profile ? (
          <>
            <span data-less={full || undefined}>{t("{share} filled", { share: share(profile.filled, profile.rows) })}</span>
            <span data-less={!full || undefined}>{t("{count} different", { count: amount(profile.distinct) })}</span>
          </>
        ) : null}
      </div>
      <span className="grid-grip" data-do="grip" title={t("Drag to resize, double-click to fit")} />
    </div>
  );
});
