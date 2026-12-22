/** The sock society's list goes through a machine, which suggests the steps itself. */
import { asMerge } from "@/engine/findings";
import { columnsOf, knowing, makeProgramme, type Programme } from "@/engine/programme";
import { societyCsv, societyFile } from "@/engine/sample";
import type { Step } from "@/engine/steps";
import type { Column } from "@/engine/table";
import type { MachineClient } from "@/machine/client";
import type { Ask } from "@/machine/types";

export const plainAsk: Ask = { sheet: "", reading: {}, steps: [], trial: null, search: "", touched: false };

export type Suggested = {
  columns: readonly Column[];
  steps: readonly Step[];
  /** The part of them that fits the lists which the branches send every month. */
  monthly: Programme;
};
export async function suggestForSociety(machine: MachineClient): Promise<Suggested> {
  await machine.call("open", { slot: "main", name: societyFile, file: new Blob([societyCsv()]), language: "en", columnName: "Column {index}" });
  const shown = await machine.call("show", plainAsk);
  const steps = await machine.call("wash", { chosen: [], refused: [], kinds: null, id: "w" });
  const columns = shown?.columns ?? [];
  // Somebody has ticked the typing mistakes in the towns as well. A wash leaves such decisions to people.
  const towns = asMerge(await machine.call("similar", { column: "c1", at: null }));
  const washed = await machine.call("show", { ...plainAsk, steps });
  const own = new Set(["c0", "c1", "c2", "c3"]);
  const kept = steps.flatMap((step, index) => {
    if (!columnsOf(step).every((id) => own.has(id))) return [];
    return [step.kind === "merge" && step.column === "c1" ? { ...step, groups: towns } : knowing(step, washed?.outcomes[index]?.learnt)];
  });
  return { columns, steps, monthly: makeProgramme("monthly", "Monthly list", kept, columns) };
}
