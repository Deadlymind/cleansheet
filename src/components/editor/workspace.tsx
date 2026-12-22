"use client";
import { ScanText } from "lucide-react";
import { useEffect, useEffectEvent, useRef } from "react";
import { faultText } from "@/components/faults";
import { Peg, Pulley } from "@/components/line-parts";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { ColumnPanel } from "./column-panel";
import { DeskBar, Dock } from "./desk-bar";
import { ExportPanel } from "./export-panel";
import { Grid } from "./grid";
import { ProgrammePanel } from "./programme-panel";
import { ProgrammesPanel } from "./programmes-panel";
import { ReadingPanel } from "./reading-panel";
import { StatusBar } from "./status-bar";
import { ToolPanel } from "./tools/tool-panel";
import { ToolsPanel } from "./tools-panel";
import { type Desk, type GridHandle, type Panel, useDesk } from "./use-desk";
import { useDeskCommands } from "./use-desk-commands";
import type { OpenFile } from "./use-file";

/** What hangs beside the table. Without anything else it is the wash programme. */
function Side({ desk, panel }: { desk: Desk; panel: Panel | null }) {
  switch (panel?.kind) {
    case "tool":
      return <ToolPanel key={panel.step.id} desk={desk} step={panel.step} change={panel.change} />;
    case "column":
      return <ColumnPanel key={panel.id} desk={desk} id={panel.id} quiet={panel.quiet} />;
    case "tools":
      return <ToolsPanel desk={desk} />;
    case "reading":
      return <ReadingPanel desk={desk} />;
    case "export":
      return <ExportPanel desk={desk} />;
    case "programmes":
      return <ProgrammesPanel desk={desk} />;
    default:
      return <ProgrammePanel desk={desk} />;
  }
}

/** One open file: the table on the line, the tools above it and the care label beside it. */
export function Workspace({ file }: { file: OpenFile }) {
  useLocale();
  const grid = useRef<GridHandle>(null);
  const field = useRef<HTMLInputElement>(null);
  const desk = useDesk(file, grid);
  useDeskCommands(desk, () => field.current?.focus());
  const { seen, shown, panel, search } = desk;
  const leave = useEffectEvent(() => {
    desk.show(null);
    desk.focusGrid();
  });
  // Escape closes the panel from anywhere, unless a field, the table, a menu or a dialog has a use for it.
  const hangs = panel !== null;
  useEffect(() => {
    if (!hangs) return;
    const press = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || document.querySelector("dialog:modal, :popover-open")) return;
      event.preventDefault();
      leave();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [hangs]);
  const opening = file.opening !== null && file.opening !== file.opened?.file.name;
  return (
    <div className="desk" data-panel={panel?.kind}>
      <DeskBar desk={desk} field={field} />
      <div className="desk-line">
        {seen.fault && !shown ? (
          <div className="desk-fault" role="alert">
            <p data-user-content="">{faultText(seen.fault)}</p>
            <button type="button" className="btn" onClick={() => desk.show({ kind: "reading" })}>
              <ScanText size={19} aria-hidden="true" />
              How this file is read
            </button>
          </div>
        ) : (
          <Grid desk={desk} ref={grid} />
        )}
        {opening ? (
          <p className="desk-opening" role="status">
            Reading your file…
          </p>
        ) : null}
        {shown && !shown.rows ? (
          <div className="desk-none">
            <p>{search ? "No rows match your search." : desk.touched ? "No row would change." : "There are no rows left."}</p>
            {search ? (
              <button type="button" className="btn" onClick={() => desk.setSearch("")}>
                Show all rows
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <aside className="side" aria-label={t("Wash programme")}>
        <span className="rope" aria-hidden="true" />
        <Pulley />
        <Peg />
        <Peg />
        <div className="side-in">
          <Side desk={desk} panel={panel} />
        </div>
      </aside>
      <StatusBar desk={desk} />
      <Dock desk={desk} />
      <p role="status" className="hidden-text" data-user-content="">
        {desk.said}
      </p>
    </div>
  );
}
