/** Puts the numbers of a profile into words. */
import type { Bar, Profile } from "@/engine/profile";
import { locale, plural, t } from "@/i18n";
import { amount, counted } from "@/lib/figures";

export const cellCount = (count: number): string => counted(count, "{count} cell", "{count} cells");

const day = (text: string): Date => new Date(`${text}T00:00:00Z`);

/** What one bar of a chart stands for: "10 to 15", "March 2026". */
export function barName(profile: Profile, { from, to }: Bar): string {
  if (profile.kind === "date") {
    const [first, last] = [day(from), day(to)];
    const wholeMonths = first.getUTCDate() === 1 && new Date(last.getTime() + 86_400_000).getUTCDate() === 1;
    const format = new Intl.DateTimeFormat(locale(), { timeZone: "UTC", year: "numeric", month: wholeMonths ? "long" : "short", ...(!wholeMonths && { day: "numeric" }) });
    return format.formatRange(first, last);
  }
  if (profile.chart === "values") return from;
  const [low, high] = [Number(from), Number(to)];
  if (profile.chart === "lengths") return low === high ? plural(low, "{count} character", "{count} characters") : t("{from} to {to} characters", { from: amount(low), to: amount(high) });
  return low === high ? amount(low) : t("{from} to {to}", { from: amount(low), to: amount(high) });
}

/** The two ends of the scale under a chart. */
export function scaleEnds(profile: Profile): readonly [string, string] {
  const [first, last] = [profile.bars[0], profile.bars[profile.bars.length - 1]];
  if (!first || !last) return ["", ""];
  if (profile.kind === "date") {
    const format = new Intl.DateTimeFormat(locale(), { timeZone: "UTC", year: "numeric", month: "short", ...(profile.bars.length && first.from.slice(0, 7) === first.to.slice(0, 7) && first.from.slice(8) !== "01" && { day: "numeric" }) });
    return [format.format(day(first.from)), format.format(day(last.to))];
  }
  return [amount(Number(first.from)), amount(Number(last.to))];
}
