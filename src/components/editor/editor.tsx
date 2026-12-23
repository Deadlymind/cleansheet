"use client";

import { rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { columnMessage, dimensions, display, displayDataset, formatCount, notice, sizeMessage, type Message } from "@/lib/data/display";
import { LiveMessage } from "./live-message";
import { LanguageMenu } from "../../app/language";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import type * as XLSX from "xlsx";
import {
  Download,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  Redo2,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LogoMark } from "@/components/site/logo";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { baseName } from "@/lib/data/export";
import { ACCEPT_ATTRIBUTE, FileParseError, formatBytes, parseFile, sheetToDataset } from "@/lib/data/parse";
import { bindSampleLabels, SAMPLES, sampleFile, type SampleId } from "@/lib/data/sample";
import { computeStats } from "@/lib/data/stats";
import {
  deleteColumns,
  deleteRows,
  editCell,
  moveColumn,
  removeDuplicates,
  removeEmptyColumns,
  removeEmptyRows,
  renameColumn,
  sortRows,
  trimWhitespace,
} from "@/lib/data/transforms";
import type { Dataset, TransformResult } from "@/lib/data/types";
import { takePendingFile } from "@/lib/pending-file";
import { cn } from "@/lib/utils";
import { ConfirmDialog, type ConfirmRequest } from "./confirm-dialog";
import { DataGrid } from "./data-grid";
import { ExportDialog } from "./export-dialog";
import { FileDropzone } from "./file-dropzone";
import { HistoryPanel } from "./history-panel";
import { StatsBar } from "./stats-bar";
import { TOOL_DIALOGS } from "./tool-dialogs";
import type { ToolId } from "./tools";
import { ToolsPanel } from "./tools-panel";
import { useEditorState } from "./use-editor-state";

function quickClean(ds: Dataset): TransformResult {
  const steps = [
    trimWhitespace(ds, { columnIds: "all", collapseSpaces: true, removeLineBreaks: false, removeInvisible: true }),
  ];
  steps.push(removeEmptyRows(steps[steps.length - 1].dataset));
  steps.push(removeEmptyColumns(steps[steps.length - 1].dataset));
  steps.push(
    removeDuplicates(steps[steps.length - 1].dataset, { columnIds: "all", ignoreCase: false, ignoreWhitespace: false }),
  );
  const applied = steps.filter((s) => s.changed > 0);
  const messages = applied.map((s) => s.describe);
  return {
    dataset: steps[steps.length - 1].dataset,
    changed: applied.reduce((n, s) => n + s.changed, 0),
    ...notice(() => messages.length ? messages.map((describe) => describe().replace(/[.。۔।]$/, "")).join(" · ") : t("Already clean — nothing to fix.")),
  };
}

function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

function sheetTitle(name: string, sample?: boolean) {
  return sample ? t(name) : name;
}

export function Editor() {
  const lang = useLocale();
  const [state, dispatch] = useEditorState();
  const workbookRef = useRef<XLSX.WorkBook | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tool, setTool] = useState<{ id: ToolId; columnId?: string; key: number } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportKey, setExportKey] = useState(0);
  const [mobilePanel, setMobilePanel] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [search, setSearch] = useState("");
  const [draggingFile, setDraggingFile] = useState(false);
  const searchParams = useSearchParams();

  const raw = state.present?.dataset;
  const sample = !!state.source?.sample;
  const dataset = useMemo(() => raw && lang ? displayDataset(raw, sample) : null, [raw, sample, lang]);
  const sourceName = state.source ? (sample ? t(state.source.name) : state.source.name) : "";
  const activeName = state.activeSheet ? sheetTitle(state.activeSheet, sample) : null;
  const stats = useMemo(() => (dataset ? computeStats(dataset) : null), [dataset]);
  const originalStats = useMemo(() => state.original && lang ? computeStats(displayDataset(state.original, sample)) : null, [state.original, sample, lang]);
  const dirty = !!state.present && state.present.dataset !== state.original;
  const canUndo = state.past.length > 0;
  const canRedo = state.future.length > 0;

  const deferredSearch = useDeferredValue(search.trim());
  const viewRows = useMemo(() => {
    if (!dataset) return [];
    if (!deferredSearch) return dataset.rows.map((_, i) => i);
    const q = deferredSearch.toLowerCase();
    const out: number[] = [];
    dataset.rows.forEach((row, i) => {
      if (row.some((v) => v.toLowerCase().includes(q))) out.push(i);
    });
    return out;
  }, [dataset, deferredSearch]);

  /* ---------------------------------------------------------------------- */
  /* Loading files                                                            */
  /* ---------------------------------------------------------------------- */

  const loadFile = useCallback(
    async (file: File, isSample = false) => {
      dispatch({ type: "loading" });
      const fileName = file.name;
      try {
        const parsed = await parseFile(file);
        const source = { name: file.name, size: file.size, kind: parsed.kind, sample: isSample };
        const opened = () => t("Opened {file}", { file: isSample ? t(fileName) : fileName });
        if (parsed.kind === "csv") {
          workbookRef.current = null;
          dispatch({ type: "load", source, dataset: isSample ? bindSampleLabels(parsed.dataset) : parsed.dataset, sheetNames: [], activeSheet: null });
          toast.success(<LiveMessage message={opened} />, {
            description: <LiveMessage message={sizeMessage(parsed.dataset)} />,
          });
        } else {
          // Open the first sheet that has data: a cover sheet with only blank cells must not block the file.
          let first = parsed.sheetNames[0];
          let ds: ReturnType<typeof sheetToDataset> | null = null;
          let firstError: unknown = null;
          for (const name of parsed.sheetNames) {
            try {
              ds = sheetToDataset(parsed.workbook, name);
              first = name;
              break;
            } catch (err) {
              firstError ??= err;
            }
          }
          if (!ds) throw firstError;
          const count = parsed.sheetNames.length;
          const size = sizeMessage(ds);
          workbookRef.current = parsed.workbook;
          dispatch({ type: "load", source, dataset: isSample ? bindSampleLabels(ds) : ds, sheetNames: parsed.sheetNames, activeSheet: first });
          toast.success(<LiveMessage message={opened} />, {
            description: <LiveMessage message={() => count > 1
              ? t("{count} worksheets. Showing “{name}”.", { count: formatCount(count), name: sheetTitle(first, isSample) })
              : display(size)} />,
          });
        }
        setSearch("");
      } catch (err) {
        dispatch({ type: "loadFailed" });
        const message =
          err instanceof FileParseError ? err.details : "Something went wrong while reading this file. Is it a valid CSV or Excel file?";
        toast.error(<LiveMessage message={() => t("Couldn't open {file}", { file: isSample ? t(fileName) : fileName })} />, { description: <LiveMessage message={message} /> });
        if (!(err instanceof FileParseError)) console.error(err);
      }
    },
    [dispatch],
  );

  const requestOpen = useCallback(
    (file: File) => {
      if (!dirty) {
        void loadFile(file);
        return;
      }
      setConfirm({
        title: "Open a different file?",
        description: () => t("Your changes to {name} will be lost unless you export them first.", {
          name: state.source ? (state.source.sample ? t(state.source.name) : state.source.name) : t("this file"),
        }),
        confirmLabel: "Discard changes and open",
        destructive: true,
        onConfirm: () => void loadFile(file),
      });
    },
    [dirty, loadFile, state.source],
  );

  // Open a file handed over from the landing page, or a sample from ?sample=.
  const bootstrapped = useRef(false);
  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    const pending = takePendingFile();
    const sample = searchParams.get("sample");
    const file = pending ?? (sample && SAMPLES.some((s) => s.id === sample) ? sampleFile(sample as SampleId) : null);
    if (file) queueMicrotask(() => void loadFile(file, !pending));
  }, [loadFile, searchParams]);

  const switchSheet = (name: string) => {
    const wb = workbookRef.current;
    if (!wb || !state.source || name === state.activeSheet) return;
    const go = () => {
      try {
        const parsed = sheetToDataset(wb, name);
        const ds = sample ? bindSampleLabels(parsed) : parsed;
        dispatch({ type: "load", source: state.source!, dataset: ds, sheetNames: state.sheetNames, activeSheet: name });
        setSearch("");
        toast.success(<LiveMessage message={() => t("Switched to “{name}”", { name: sheetTitle(name, sample) })} />, {
          description: <LiveMessage message={sizeMessage(ds)} />,
        });
      } catch (err) {
        toast.error(<LiveMessage message={() => t("Couldn't open worksheet “{name}”", { name: sheetTitle(name, sample) })} />, {
          description: <LiveMessage message={err instanceof FileParseError ? err.details : "The file does not contain any data."} />,
        });
      }
    };
    if (!dirty) return go();
    setConfirm({
      title: () => t("Switch to “{name}”?", { name: sheetTitle(name, sample) }),
      description: () => t("Your changes to “{name}” will be lost unless you export them first.", {
        name: sheetTitle(state.activeSheet ?? "", sample),
      }),
      confirmLabel: "Discard changes and switch",
      destructive: true,
      onConfirm: go,
    });
  };

  const closeFile = () => {
    const go = () => {
      workbookRef.current = null;
      dispatch({ type: "close" });
      setSearch("");
    };
    if (!dirty) return go();
    setConfirm({
      title: "Close this file?",
      description: "Your changes will be lost unless you export them first.",
      confirmLabel: "Discard changes",
      destructive: true,
      onConfirm: go,
    });
  };

  /* ---------------------------------------------------------------------- */
  /* Applying changes                                                         */
  /* ---------------------------------------------------------------------- */

  const apply = useCallback(
    (result: TransformResult, label: Message): boolean => {
      if (!result.changed) {
        toast.info(<LiveMessage message={result.describe} />);
        return false;
      }
      dispatch({ type: "apply", dataset: result.dataset, label });
      toast.success(<LiveMessage message={result.describe} />, {
        action: { label: <LiveMessage message="Undo" />, onClick: () => dispatch({ type: "undo" }) },
      });
      return true;
    },
    [dispatch],
  );

  const undo = useCallback(() => {
    if (!canUndo) return;
    const label = state.present?.label;
    dispatch({ type: "undo" });
    if (label) toast(<LiveMessage message={() => t("Undid: {action}", { action: display(label) })} />);
  }, [canUndo, dispatch, state.present?.label]);

  const redo = useCallback(() => {
    if (!canRedo) return;
    const label = state.future[0]?.label;
    dispatch({ type: "redo" });
    if (label) toast(<LiveMessage message={() => t("Redid: {action}", { action: display(label) })} />);
  }, [canRedo, dispatch, state.future]);

  const restore = () => {
    if (!dirty) return;
    setConfirm({
      title: "Restore the original data?",
      description: "All rows and columns go back to how they were when you opened the file. You can still undo this.",
      confirmLabel: "Restore original",
      onConfirm: () => {
        dispatch({ type: "restore" });
        toast.success(<LiveMessage message="Restored the original data" />);
      },
    });
  };

  const openTool = useCallback(
    (id: ToolId, columnId?: string) => {
      setMobilePanel(false);
      if (!dataset) return;
      if (id === "quick") return void apply(quickClean(dataset), "Quick clean");
      if (id === "emptyRows") return void apply(removeEmptyRows(dataset), "Removed empty rows");
      if (id === "emptyColumns") return void apply(removeEmptyColumns(dataset), "Removed empty columns");
      setTool({ id, columnId, key: Date.now() });
    },
    [apply, dataset],
  );

  /* ---------------------------------------------------------------------- */
  /* Global listeners                                                         */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || isTypingTarget(e.target)) return;
      if (document.querySelector("[role=dialog]")) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  /* ---------------------------------------------------------------------- */
  /* Render                                                                   */
  /* ---------------------------------------------------------------------- */

  const loading = state.status === "loading";
  const ActiveDialog = tool ? TOOL_DIALOGS[tool.id] : undefined;
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden bg-background"
      onDragOver={(e) => {
        if (!dataset || !hasFiles(e)) return;
        e.preventDefault();
        if (!draggingFile) setDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.relatedTarget === null) setDraggingFile(false);
      }}
      onDrop={(e) => {
        if (!dataset || !hasFiles(e)) return;
        e.preventDefault();
        setDraggingFile(false);
        const file = e.dataTransfer.files[0];
        if (file) requestOpen(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) requestOpen(file);
          e.target.value = "";
        }}
      />

      {/* Top bar */}
      {/* With a table open the bar is full. The design button takes its room from the gaps, and very small phones do without it here. */}
      <header className={cn("flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2 sm:gap-3 sm:px-4", dataset && "sm:max-[1240px]:gap-x-2.5!")}>
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight" aria-label="CleanSheet home">
          <LogoMark />
          <span className="hidden text-[15px] md:inline">CleanSheet</span>
        </Link>

        {state.source && dataset && (
          <>
            <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
            <div className="order-last flex min-w-0 basis-full items-center gap-2 sm:order-none sm:flex-1 sm:basis-auto">
              <FileSpreadsheet className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
              <span translate="no" dir="auto" className="max-w-[9rem] truncate text-sm font-medium sm:max-w-[16rem]" title={sourceName}>
                {sourceName}
              </span>
              <Badge variant="secondary" className="hidden tabular md:inline-flex">
                {formatBytes(state.source.size)}
              </Badge>
              {state.sheetNames.length > 0 && (
                <Select dir={rtl() ? "rtl" : "ltr"} value={state.activeSheet ?? undefined} onValueChange={switchSheet}>
                  <SelectTrigger size="sm" className="h-7 max-w-[10rem] gap-1 text-xs" aria-label="Worksheet">
                    <SelectValue translate="no"><span className="truncate">{activeName}</span></SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {state.sheetNames.map((n) => (
                      <SelectItem key={n} value={n} translate="no">
                        {sheetTitle(n, sample)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {dirty && (
                <span className="hidden size-2 shrink-0 rounded-full bg-amber-500 lg:block" title="Unsaved changes — export to keep them" />
              )}
            </div>
          </>
        )}

        <div className={cn("ms-auto flex items-center gap-0 sm:gap-1", dataset && "max-[375px]:[&_.ld-design]:hidden! sm:max-[1240px]:gap-0!")}>
          {dataset && (
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={undo} disabled={!canUndo} aria-label="Undo">
                    <Undo2 className="rtl:rotate-y-180" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent translate="no">{t("Undo")} {canUndo && state.present && `“${display(state.present.label)}”`} (Ctrl+Z)</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={redo} disabled={!canRedo} aria-label="Redo">
                    <Redo2 className="rtl:rotate-y-180" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent translate="no">{t("Redo")} {canRedo && `“${display(state.future[0].label)}”`} (Ctrl+Y)</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={restore} disabled={!dirty} aria-label="Restore original data">
                    <RotateCcw />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Restore original data</TooltipContent>
              </Tooltip>
              <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={() => fileInputRef.current?.click()} aria-label="Open another file">
                    <FolderOpen />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Open another file</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={closeFile} aria-label="Close file" className="hidden sm:inline-flex">
                    <X />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Close file</TooltipContent>
              </Tooltip>
              <Button
                aria-label="Export"
                className="ms-1 bg-brand text-brand-foreground hover:bg-brand/90 max-sm:px-2"
                onClick={() => {
                  setExportKey((k) => k + 1);
                  setExportOpen(true);
                }}
              >
                <Download /> <span className="hidden sm:inline">Export</span>
              </Button>
            </>
          )}
          <LanguageMenu />

          <ThemeToggle />
        </div>
      </header>

      {dataset && stats && originalStats && state.present ? (
        <div className="relative flex min-h-0 flex-1">
          <aside className="hidden w-[272px] shrink-0 flex-col overflow-y-auto border-e bg-muted/20 lg:flex">
            <ToolsPanel stats={stats} onTool={openTool} />
          </aside>

          <main className="flex min-w-0 flex-1 flex-col">
            <StatsBar before={originalStats} after={stats} />
            <div className="flex items-center gap-2 border-b px-3 py-2 sm:px-4">
              <Button variant="outline" size="sm" className="xl:hidden" onClick={() => setMobilePanel(true)}>
                <SlidersHorizontal /> Tools
              </Button>
              <div className="relative min-w-0 flex-1 max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search rows…"
                  aria-label="Search rows"
                  className="h-8 pr-8 pl-8"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute top-1/2 end-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                    aria-label="Clear search"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
              <span translate="no" className="hidden text-xs whitespace-nowrap text-muted-foreground tabular sm:inline">
                {deferredSearch
                  ? t("{shown} of {total} rows", { shown: formatCount(viewRows.length), total: formatCount(dataset.rows.length) })
                  : dimensions(dataset)}
              </span>
              <span className="ms-auto hidden min-w-0 max-w-xs text-xs text-muted-foreground 2xl:inline">
                Double-click a cell or header to edit · drag headers to reorder
              </span>
            </div>
            <div className="relative min-h-0 flex-1">
              <DataGrid
                dataset={dataset}
                viewRows={viewRows}
                highlight={deferredSearch}
                onEditCell={(r, c, v) => apply(editCell(dataset, r, c, v), "Edited a cell")}
                onRenameColumn={(c, n) => apply(renameColumn(dataset, c, n), "Renamed a column")}
                onMoveColumn={(c, to) => apply(moveColumn(dataset, c, to), "Moved a column")}
                onDeleteColumn={(c) => apply(deleteColumns(dataset, [c]), "Deleted a column")}
                onDeleteRow={(r) => apply(deleteRows(dataset, [r]), () => t("Deleted row {index}", { index: formatCount(r + 1) }))}
                onSort={(c, d) =>
                  apply(sortRows(dataset, c, d), columnMessage("Sorted by “{name}”", dataset.columns.find((x) => x.id === c)))
                }
                onOpenTool={openTool}
              />
              {loading && (
                <div className="absolute inset-0 z-40 flex items-center justify-center bg-background/70 backdrop-blur-sm">
                  <Loader2 className="size-6 animate-spin text-brand" />
                </div>
              )}
            </div>
          </main>

          <aside className="hidden w-64 shrink-0 flex-col border-s bg-muted/20 xl:flex">
            <HistoryPanel
              past={state.past}
              present={state.present}
              future={state.future}
              onJump={(id) => dispatch({ type: "jump", id })}
            />
            <div className="flex items-start gap-2 border-t p-4 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-brand" />
              Your data stays in this browser tab. Nothing is uploaded.
            </div>
          </aside>

          {draggingFile && (
            <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-brand-soft/80 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-brand bg-background px-10 py-8">
                <Upload className="size-6 text-brand" />
                <p className="font-medium">Drop to open this file</p>
              </div>
            </div>
          )}

          <Sheet open={mobilePanel} onOpenChange={setMobilePanel}>
            <SheetContent side={rtl() ? "right" : "left"} className="w-[300px] gap-0 p-0 sm:max-w-[300px]">
              <SheetHeader className="border-b">
                <SheetTitle>Tools</SheetTitle>
                <SheetDescription>Clean and reshape your data.</SheetDescription>
              </SheetHeader>
              <Tabs dir={rtl() ? "rtl" : "ltr"} defaultValue="tools" className="min-h-0 flex-1 gap-0">
                <TabsList className="mx-3 mt-3 w-auto">
                  <TabsTrigger value="tools">Tools</TabsTrigger>
                  <TabsTrigger value="history" translate="no">{t("History")} ({formatCount(state.past.length)})</TabsTrigger>
                </TabsList>
                <TabsContent value="tools" className="min-h-0 overflow-y-auto">
                  <ToolsPanel stats={stats} onTool={openTool} />
                </TabsContent>
                <TabsContent value="history" className="flex min-h-0 flex-col">
                  <HistoryPanel
                    past={state.past}
                    present={state.present}
                    future={state.future}
                    onJump={(id) => dispatch({ type: "jump", id })}
                  />
                </TabsContent>
              </Tabs>
            </SheetContent>
          </Sheet>

          {ActiveDialog && tool && (
            <ActiveDialog
              key={tool.key}
              dataset={dataset}
              columnId={tool.columnId}
              onApply={(result, label) => apply(result, label)}
              onClose={() => setTool(null)}
            />
          )}

          <ExportDialog
            key={exportKey}
            open={exportOpen}
            onOpenChange={setExportOpen}
            dataset={dataset}
            defaultName={t("{name}-cleaned", { name: `${baseName(sourceName)}${activeName && state.sheetNames.length > 1 ? `-${activeName}` : ""}` })}
            defaultFormat={state.source?.kind === "xlsx" ? "xlsx" : "csv"}
            defaultSheetName={activeName ?? t("Cleaned data")}
          />
        </div>
      ) : (
        <EmptyState loading={loading} onFile={requestOpen} onSample={(id) => void loadFile(sampleFile(id), true)} />
      )}

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

function EmptyState({
  loading,
  onFile,
  onSample,
}: {
  loading: boolean;
  onFile: (file: File) => void;
  onSample: (id: SampleId) => void;
}) {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-12 sm:py-20">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Open a spreadsheet to start cleaning</h1>
          <p className="text-muted-foreground">
            Your file is read by this browser tab only. Nothing is uploaded, stored or tracked.
          </p>
        </div>
        <FileDropzone onFile={onFile} busy={loading} />
        <div className="space-y-3">
          <p className="text-center text-sm text-muted-foreground">No file handy? Try a sample:</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={loading}
                onClick={() => onSample(s.id)}
                className="group flex items-start gap-3 rounded-xl border bg-card p-4 text-start transition-colors hover:border-brand/50 hover:bg-brand-soft/40 disabled:opacity-60"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:bg-brand-soft group-hover:text-brand">
                  <FileSpreadsheet className="size-4.5" />
                </span>
                <span className="grid min-w-0 gap-1 break-words">
                  <span className="text-sm font-medium">
                    {s.title} <span className="font-normal text-muted-foreground">· <bdi translate="no">{t(s.name)}</bdi></span>
                  </span>
                  <span className="text-xs text-muted-foreground">{s.description}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <ul className="mx-auto grid max-w-xl gap-2 text-sm text-muted-foreground sm:grid-cols-3">
          {["Remove duplicates & blanks", "Fix phone numbers", "Export CSV or Excel"].map((t) => (
            <li key={t} className="flex items-center justify-center gap-1.5">
              <span className="size-1.5 rounded-full bg-brand" /> {t}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
