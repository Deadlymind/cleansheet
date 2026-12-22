"use client";
import { cellCount } from "@/components/profile/words";
import { readDate, settle, writeDate } from "@/engine/dates";
import { locale, t } from "@/i18n";
import { amount } from "@/lib/figures";
import type { Doubt } from "@/machine/types";

const longDay = (value: string, order: "day" | "month"): string => {
  const read = readDate(value, true);
  return read ? writeDate(settle(read, order), "long", locale(), false) : value;
};
/** 03/04/2026 is the 3rd of April or the 4th of March. */
export const twoDays = (value: string): string => t("{one} or {other}", { one: longDay(value, "day"), other: longDay(value, "month") });

/** Values a tool leaves alone. They keep their stains in the table. */
export function Left({ title, doubts, tone = "red", children }: { title: string; doubts: readonly Doubt[] | undefined; tone?: "red" | "ochre"; children?: (value: string) => string }) {
  if (!doubts?.length) return null;
  const count = doubts.reduce((sum, doubt) => sum + doubt.count, 0);
  return (
    <section className="left-alone" data-tone={tone}>
      <h3>{title}</h3>
      <p data-user-content="">{cellCount(count)}</p>
      <ul data-user-content="">
        {doubts.slice(0, 12).map(({ column, value, count: times }) => (
          <li key={`${column} ${value}`}>
            <span dir="auto">{value}</span>
            {children ? <small>{children(value)}</small> : null}
            {times > 1 ? <span className="value-count">{amount(times)}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
