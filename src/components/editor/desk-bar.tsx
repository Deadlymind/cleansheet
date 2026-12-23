"use client";
import { ChevronDown, ClipboardPaste, Download, FileClock, FolderOpen, Redo2, RotateCcw, ScanText, Search, Table2, Undo2, X } from "lucide-react";
import { type RefObject, useId, useRef, useState } from "react";
import { sheetText, stepLooks } from "@/components/steps/words";
import { CareSymbol, type SymbolName } from "@/components/symbols";
import { sampleNames, type SampleId } from "@/engine/sample";
import { t } from "@/i18n";
import { amount, rough } from "@/lib/figures";
import { useLocale } from "@/use-locale";
import { type Item, MenuButton, MenuList } from "./menu";
import type { ToolKind } from "./tools/start-job";
import type { Desk } from "./use-desk";

type Tool = ToolKind | "blankRows" | "blankColumns";
/** All tools, sorted by what they work on, as the care symbols are. The names are English texts. */
export const toolGroups: readonly { name: string; symbol: SymbolName; tools: readonly Tool[] }[] = [
  { name: "Rows", symbol: "doubles", tools: ["doubles", "blankRows", "filter", "sort"] },
  { name: "Columns", symbol: "columns", tools: ["layout", "blankColumns", "split", "join", "lookup"] },
  { name: "Cells", symbol: "spaces", tools: ["spaces", "merge", "replace", "case", "fill", "fillers", "letters", "check"] },
  { name: "Formats", symbol: "dates", tools: ["phones", "dates", "numbers"] },
];
const sampleTitles: Record<SampleId, string> = { socks: "Sample: members of a sock society", contacts: "Sample: messy contacts", orders: "Sample: a workbook with orders" };

/** The upper edge of the workspace: the file, the way back, the tools, the search and the way out. */
export function DeskBar({ desk, field }: { desk: Desk; field: RefObject<HTMLInputElement | null> }) {
  useLocale();
  const { file, shown, size, steps } = desk;
  const fileMenu = useId();
  const nameButton = useRef<HTMLButtonElement>(null);
  /** Without room for the search field, it opens over the bar. */
  const [searching, setSearching] = useState(false);
  const { opened } = file;
  const name = opened?.file.name ?? "";
  const closeSearch = () => {
    setSearching(false);
    desk.setSearch("");
    desk.focusGrid();
  };
  const icon = (Icon: typeof Search) => <Icon size={19} strokeWidth={2.1} aria-hidden="true" />;
  const fileItems: Item[] = [
    { id: "open", title: t("Open another file"), icon: icon(FolderOpen), run: file.intake.pick },
    { id: "paste", title: t("Paste a table"), icon: icon(ClipboardPaste), run: file.openCopied },
    ...(file.last ? [{ id: "last", title: t("Back to {name}", { name: file.last }), icon: icon(FileClock), run: file.goBack }] : []),
    { id: "reading", title: t("How this file is read"), icon: icon(ScanText), run: () => desk.show({ kind: "reading" }), apart: true },
    { id: "restore", title: t("Restore original data"), icon: icon(RotateCcw), run: desk.restore, disabled: !steps.length },
    ...(Object.keys(sampleNames) as SampleId[]).map((id, index) => ({ id, title: t(sampleTitles[id]), icon: icon(Table2), run: () => file.openSample(id), apart: index === 0 })),
  ];
  const clean = steps.length > 0 && !desk.report?.findings.some(({ job }) => job);
  return (
    <div className="bar">
      <h1 className="bar-name" data-user-content="">
        <button ref={nameButton} type="button" className="name-button" popoverTarget={fileMenu} aria-haspopup="menu" title={name}>
          <span dir="auto">{name}</span>
          <ChevronDown size={18} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </h1>
      <MenuList id={fileMenu} label={t("File")} items={fileItems} anchor={() => nameButton.current?.getBoundingClientRect()} />
      {opened && opened.sheets.length > 1 ? (
        <select className="field bar-sheets" aria-label="Worksheet" value={file.work.sheet} onChange={(event) => desk.openSheet(event.target.value)} data-user-content="">
          {opened.sheets.map((sheet) => (
            <option key={sheet} value={sheet}>
              {sheetText(sheet, opened.hidden)}
            </option>
          ))}
        </select>
      ) : null}
      <div className="bar-history">
        <button type="button" className="icon-button" aria-label="Undo" title="Undo" disabled={!desk.canUndo} onClick={desk.undo}>
          <Undo2 size={21} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" aria-label="Redo" title="Redo" disabled={!desk.canRedo} onClick={desk.redo}>
          <Redo2 size={21} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-button bar-find"
          aria-label="Search rows"
          title="Search rows"
          aria-expanded={searching}
          onClick={() => {
            setSearching(true);
            field.current?.focus();
          }}
        >
          <Search size={21} aria-hidden="true" />
        </button>
      </div>
      <div className="bar-tools" role="group" aria-label="Tools">
        {toolGroups.map((group) => (
          <MenuButton key={group.name} label={t(group.name)} items={group.tools.map((kind) => ({ id: kind, title: t(stepLooks[kind].name), icon: <CareSymbol name={stepLooks[kind].symbol} size={24} />, run: () => desk.startTool(kind) }))} className="tool-button">
            <CareSymbol name={group.symbol} size={23} />
            {group.name}
            <ChevronDown size={16} strokeWidth={2.4} aria-hidden="true" />
          </MenuButton>
        ))}
      </div>
      <div
        className="bar-search"
        data-open={searching || desk.search !== "" || undefined}
        role="search"
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          closeSearch();
        }}
      >
        <Search size={18} aria-hidden="true" />
        <input ref={field} type="search" className="field" data-search-field="" aria-label="Search rows" placeholder="Search rows…" value={desk.search} onChange={(event) => desk.setSearch(event.target.value)} />
        {desk.search && shown ? (
          <span className="bar-hits" role="status" data-user-content="">
            {t("{shown} of {total} rows", { shown: amount(size.rows), total: amount(shown.size.rows) })}
          </span>
        ) : null}
        <button type="button" className="icon-button bar-close" aria-label="Close the search" title="Close the search" onClick={closeSearch}>
          <X size={21} aria-hidden="true" />
        </button>
      </div>
      <div className="bar-out">
        {opened?.sample ? (
          <button type="button" className="btn btn-peg" onClick={file.intake.pick}>
            <FolderOpen size={19} aria-hidden="true" />
            Open your own file
          </button>
        ) : (
          <button type="button" className="icon-button bar-open" aria-label="Open another file" title="Open another file" onClick={file.intake.pick}>
            <FolderOpen size={21} aria-hidden="true" />
          </button>
        )}
        <button type="button" className={clean ? "btn btn-main" : "btn"} onClick={() => desk.show({ kind: "export" })} disabled={!shown}>
          <Download size={19} aria-hidden="true" />
          Download
        </button>
      </div>
    </div>
  );
}

/** On a phone the same things are along the lower edge, where the thumb is. */
export function Dock({ desk }: { desk: Desk }) {
  useLocale();
  const stains = desk.report?.findings.reduce((sum, { count }) => sum + count, 0) ?? 0;
  const at = desk.panel?.kind;
  const flip = (kind: "programme" | "tools" | "export") => desk.show(at === kind ? null : { kind });
  return (
    <div className="dock" role="group" aria-label="Tools">
      <button type="button" aria-pressed={at === "programme"} onClick={() => flip("programme")}>
        <CareSymbol name="spaces" size={26} />
        <span>Wash</span>
        {stains ? (
          <span className="dock-count" data-user-content="">
            {rough(stains)}
          </span>
        ) : null}
      </button>
      <button type="button" aria-pressed={at === "tools"} onClick={() => flip("tools")}>
        <CareSymbol name="columns" size={26} />
        <span>Tools</span>
      </button>
      <button type="button" aria-pressed={at === "export"} onClick={() => flip("export")} disabled={!desk.shown}>
        <Download size={25} aria-hidden="true" />
        <span>Download</span>
      </button>
    </div>
  );
}
