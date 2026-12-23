"use client";
import { cellCount } from "@/components/profile/words";
import { longDay } from "@/components/steps/words";
import { locale, t } from "@/i18n";
import { amount } from "@/lib/figures";
import type { Doubt } from "@/machine/types";
import type { Desk } from "../use-desk";

/** 03/04/2026 is the 3rd of April or the 4th of March. */
export const everyDay = ({ days = [] }: Doubt): string => new Intl.ListFormat(locale(), { type: "disjunction" }).format(days.map(longDay));

type Kind = "doubts" | "unreadable";
/** Values a tool leaves alone, or is not sure about. They keep their stains in the table. */
export function Left({ desk: { effect }, kind, title, children }: { desk: Desk; kind: Kind; title: string; children?: (doubt: Doubt) => string }) {
  if (!effect?.[kind].length) return null;
  return (
    <section className="left-alone" data-tone={kind === "doubts" ? "ochre" : "red"}>
      <h3>{title}</h3>
      <p data-user-content="">{cellCount(kind === "doubts" ? effect.doubtful : effect.unread)}</p>
      <ul data-user-content="">
        {effect[kind].slice(0, 12).map((doubt) => {
          const more = children?.(doubt);
          return (
            <li key={`${doubt.column} ${doubt.value}`}>
              <span dir="auto">{doubt.value.trim() || t("(empty)")}</span>
              {more ? <small>{more}</small> : null}
              {doubt.count > 1 ? <span className="value-count">{amount(doubt.count)}</span> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
