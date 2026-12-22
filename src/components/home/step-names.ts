import type { SymbolName } from "@/components/symbols";
import type { DemoStep } from "./demo";

type Look = {
  /** Its line on the care label. */
  name: string;
  symbol: SymbolName;
  /** Wet work moves across the cells as foam, an iron goes down the column, and rows are simply taken out. */
  how: "foam" | "iron" | "rows";
  /** How long the wave takes. */
  time: number;
  /** The column to look at on a narrow screen. */
  column: number;
};
export const looks: Record<DemoStep, Look> = {
  letters: { name: "Garbled letters", symbol: "letters", how: "foam", time: 950, column: 0 },
  spaces: { name: "Stray spaces", symbol: "spaces", how: "foam", time: 1050, column: 0 },
  blankRows: { name: "Empty rows", symbol: "blankRows", how: "rows", time: 700, column: 0 },
  similar: { name: "Odd spellings", symbol: "similar", how: "foam", time: 950, column: 1 },
  phones: { name: "Phone numbers", symbol: "phones", how: "iron", time: 1250, column: 2 },
  dates: { name: "Dates", symbol: "dates", how: "iron", time: 1250, column: 3 },
  doubles: { name: "Duplicate rows", symbol: "doubles", how: "rows", time: 900, column: 0 },
};
