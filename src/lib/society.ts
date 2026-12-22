/** The sock society's list goes through a machine, which suggests the steps itself. */
import { columnsOf, makeProgramme, type Programme } from "@/engine/programme";
import { societyCsv, societyFile } from "@/engine/sample";
import type { Step } from "@/engine/steps";
import type { Column } from "@/engine/table";
import type { MachineClient } from "@/machine/client";
import type { Ask } from "@/machine/types";

export const plainAsk: Ask = { sheet: "", reading: {}, steps: [], trial: null, search: "", touched: false };

export type Suggested = { columns: readonly Column[]; steps: readonly Step[] };
export async function suggestForSociety(machine: MachineClient): Promise<Suggested> {
  await machine.call("open", { slot: "main", name: societyFile, file: new Blob([societyCsv()]), language: "en", columnName: "Column {index}" });
  const shown = await machine.call("show", plainAsk);
  const steps = await machine.call("wash", { chosen: [], refused: [], kinds: null, id: "w" });
  return { columns: shown?.columns ?? [], steps };
}

/** The part of it that fits the lists which the branches send every month: they have four of the columns. */
export function monthlyProgramme({ columns, steps }: Suggested): Programme {
  const own = new Set(["c0", "c1", "c2", "c3"]);
  return makeProgramme("monthly", "Monthly list", steps.filter((step) => columnsOf(step).every((id) => own.has(id))), columns);
}
