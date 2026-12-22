/** The washing machine of the home page. It starts when somebody first asks for a wash. */
import type { Profile } from "@/engine/profile";
import { plainAsk, suggestForSociety, type Suggested } from "@/lib/society";
import { MachineClient } from "@/machine/client";
import type { Report, ShownRow } from "@/machine/types";

export type WashedSociety = Suggested & { profiles: readonly Profile[]; rows: readonly ShownRow[] };

let latest: Report | null = null;
const waiting = new Set<(report: Report) => void>();
export const homeMachine = new MachineClient({
  report: (report) => {
    latest = report;
    for (const tell of waiting) tell(report);
  },
});
const reportOf = (version: number): Promise<Report> =>
  new Promise((resolve) => {
    if (latest?.version === version) {
      resolve(latest);
      return;
    }
    const tell = (report: Report) => {
      if (report.version !== version) return;
      waiting.delete(tell);
      resolve(report);
    };
    waiting.add(tell);
  });

let washed: Promise<WashedSociety> | null = null;
/** Runs the sock society's whole list through the wash, once. */
export function washSociety(): Promise<WashedSociety> {
  washed ??= (async () => {
    const { steps, monthly } = await suggestForSociety(homeMachine);
    const shown = await homeMachine.call("show", { ...plainAsk, steps });
    if (!shown) throw new Error("The wash was interrupted");
    const { profiles } = await reportOf(shown.version);
    const rows = (await homeMachine.call("rows", { version: shown.version, from: 0, to: shown.rows })) ?? [];
    return { columns: shown.columns, profiles, rows, steps, monthly };
  })();
  washed.catch(() => {
    washed = null;
  });
  return washed;
}
