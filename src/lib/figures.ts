/** Numbers the way the visitor's language writes them. */
import { locale, plural } from "@/i18n";

export const amount = (value: number): string => value.toLocaleString(locale(), { maximumFractionDigits: 2 });

/** A count in words: "1,204 rows". `{count}` in the text is the number. */
export const counted = (count: number, one: string, other: string): string => plural(count, one, other).replace(String(count), amount(count));

/** How much of a whole, in per cent. Never 100 % while something is missing, and never 0 % while there is something. */
export function share(part: number, whole: number): string {
  if (!whole) return "0%";
  const shown = part === whole ? 100 : part === 0 ? 0 : Math.min(99, Math.max(1, Math.round((part / whole) * 100)));
  return (shown / 100).toLocaleString(locale(), { style: "percent" });
}
