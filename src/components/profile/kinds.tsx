import { AtSign, CalendarDays, CircleDashed, Hash, Link2, type LucideIcon, Phone, ScanBarcode, ToggleLeft, Type } from "lucide-react";
import type { ColumnKind } from "@/engine/profile";

const kinds: Record<ColumnKind, { name: string; Icon: LucideIcon }> = {
  text: { name: "Text", Icon: Type },
  number: { name: "Numbers", Icon: Hash },
  date: { name: "Dates", Icon: CalendarDays },
  phone: { name: "Phone numbers", Icon: Phone },
  email: { name: "Email addresses", Icon: AtSign },
  web: { name: "Web addresses", Icon: Link2 },
  yesno: { name: "Yes or no", Icon: ToggleLeft },
  code: { name: "Codes", Icon: ScanBarcode },
  empty: { name: "Nothing", Icon: CircleDashed },
};

/** What a column holds, in words. An English text: the page or `t()` translates it. */
export const kindName = (kind: ColumnKind): string => kinds[kind].name;

export function KindIcon({ kind, size = 16 }: { kind: ColumnKind; size?: number }) {
  const { Icon } = kinds[kind];
  return <Icon size={size} strokeWidth={2.2} aria-hidden="true" />;
}
