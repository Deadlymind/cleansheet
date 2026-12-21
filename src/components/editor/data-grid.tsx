"use client";

import { plural, rtl, t } from "@/i18n";
import { formatCount } from "@/lib/data/display";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownAZ,
  ArrowLeft,
  ArrowRight,
  ArrowUpAZ,
  CaseSensitive,
  ChevronDown,
  Eraser,
  Filter,
  GripVertical,
  Pencil,
  Phone,
  Replace,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Dataset } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import type { ToolId } from "./tools";

const ROW_H = 32;
const HEADER_H = 38;
const INDEX_W = 64;
const OVERSCAN = 12;
const MIN_COL_W = 72;
const MAX_COL_W = 420;

export interface DataGridProps {
  dataset: Dataset;
  /** Indices into dataset.rows that should be displayed, in order. */
  viewRows: number[];
  highlight: string;
  onEditCell: (rowIndex: number, columnId: string, value: string) => void;
  onRenameColumn: (columnId: string, name: string) => void;
  onMoveColumn: (columnId: string, toIndex: number) => void;
  onDeleteColumn: (columnId: string) => void;
  onDeleteRow: (rowIndex: number) => void;
  onSort: (columnId: string, direction: "asc" | "desc") => void;
  onOpenTool: (tool: ToolId, columnId?: string) => void;
}

function estimateWidths(ds: Dataset): number[] {
  const sample = ds.rows.slice(0, 60);
  return ds.columns.map((col, c) => {
    let chars = col.name.length + 4;
    for (const row of sample) chars = Math.max(chars, Math.min(row[c].length, 48));
    return Math.max(MIN_COL_W, Math.min(MAX_COL_W, Math.round(chars * 8 + 36)));
  });
}

function renderValue(value: string, highlight: string): ReactNode {
  if (value === "") return null;
  const lead = value.length - value.trimStart().length;
  const trail = value.length - value.trimEnd().length;
  const core = value.slice(lead, value.length - trail || undefined);
  let body: ReactNode = core;
  if (highlight) {
    const i = core.toLowerCase().indexOf(highlight.toLowerCase());
    if (i !== -1) {
      body = (
        <>
          {core.slice(0, i)}
          <mark className="rounded-sm bg-yellow-300/70 px-px text-foreground dark:bg-yellow-500/40">
            {core.slice(i, i + highlight.length)}
          </mark>
          {core.slice(i + highlight.length)}
        </>
      );
    }
  }
  if (!lead && !trail) return body;
  const dots = (n: number) => (
    <span className="text-amber-500" title={plural(n, "{count} extra space", "{count} extra spaces")}>
      {"·".repeat(Math.min(n, 6))}
    </span>
  );
  return (
    <>
      {lead > 0 && dots(lead)}
      {body}
      {trail > 0 && dots(trail)}
    </>
  );
}

export function DataGrid(props: DataGridProps) {
  const { dataset, viewRows } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(600);
  const [manualWidths, setManualWidths] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<{ row: number; columnId: string; value?: string } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewportH(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const estimated = useMemo(() => estimateWidths(dataset), [dataset]);
  const widths = dataset.columns.map((c, i) => manualWidths[c.id] ?? estimated[i]);
  const totalWidth = INDEX_W + widths.reduce((a, b) => a + b, 0);

  const total = viewRows.length;
  const start = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
  const end = Math.min(total, Math.ceil((scrollTop + viewportH) / ROW_H) + OVERSCAN);

  const startResize = useCallback((columnId: string, startWidth: number, startX: number) => {
    const onMove = (e: PointerEvent) => {
      const w = Math.max(MIN_COL_W, Math.min(900, startWidth + (rtl() ? -1 : 1) * (e.clientX - startX)));
      setManualWidths((m) => ({ ...m, [columnId]: w }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.cursor = "";
    };
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, []);

  const commitEdit = () => {
    if (!editing) return;
    if (editing.value !== undefined) props.onEditCell(editing.row, editing.columnId, editing.value);
    setEditing(null);
  };

  const rows: ReactNode[] = [];
  for (let v = start; v < end; v++) {
    const r = viewRows[v];
    const row = dataset.rows[r];
    if (!row) continue;
    rows.push(
      <div key={r} className="group/row flex border-b border-border/60 hover:bg-muted/40" style={{ height: ROW_H }}>
        <RowIndexCell index={r} onDelete={props.onDeleteRow} />
        {dataset.columns.map((col, c) => {
          const isEditing = editing?.row === r && editing.columnId === col.id;
          return (
            <div
              key={col.id}
              role="gridcell" data-user-content=""
              className={cn(
                "relative flex shrink-0 items-center border-e border-border/50 px-2.5 text-[13px] leading-none whitespace-pre",
                row[c] === "" && "bg-muted/25",
              )}
              style={{ width: widths[c] }}
              title={row[c].length > 30 ? row[c] : undefined}
              onDoubleClick={() => {
                // Not while this cell is being edited: a double-click to select a word threw away what was typed.
                if (!isEditing) setEditing({ row: r, columnId: col.id });
              }}
            >
              {isEditing ? (
                <input
                  dir="auto"
                  autoFocus
                  aria-label={t("Edit {name}, row {index}", { name: col.name, index: formatCount(r + 1) })}
                  className="absolute inset-0 z-10 w-full bg-background px-2.5 text-[13px] ring-2 ring-brand outline-none"
                  value={editing.value ?? row[c]}
                  onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                  onBlur={commitEdit}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitEdit();
                    if (e.key === "Escape") setEditing(null);
                  }}
                />
              ) : (
                <span dir="auto" className="truncate">{renderValue(row[c], props.highlight)}</span>
              )}
            </div>
          );
        })}
      </div>,
    );
  }

  return (
    <div
      ref={scrollRef}
      className="relative h-full overflow-auto overscroll-contain"
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      role="grid"
      aria-rowcount={total + 1}
      aria-colcount={dataset.columns.length}
    >
      <div className="relative" style={{ width: totalWidth, minWidth: "100%", height: HEADER_H + total * ROW_H }}>
        <div
          className="sticky top-0 z-20 flex border-b border-border bg-muted/80 backdrop-blur-sm"
          style={{ height: HEADER_H, width: totalWidth, minWidth: "100%" }}
          role="row"
        >
          <div
            className="sticky start-0 z-30 flex shrink-0 items-center justify-end border-e border-border bg-muted px-3 text-xs font-medium text-muted-foreground"
            style={{ width: INDEX_W }}
          >
            #
          </div>
          {dataset.columns.map((col, c) => (
            <HeaderCell
              {...props}
              key={col.id}
              columnId={col.id}
              name={col.name}
              index={c}
              count={dataset.columns.length}
              width={widths[c]}
              isDragging={dragId === col.id}
              isDropTarget={dropIndex === c && dragId !== null && dragId !== col.id}
              onDragStart={() => setDragId(col.id)}
              onDragEnd={() => {
                setDragId(null);
                setDropIndex(null);
              }}
              onDragOverIndex={setDropIndex}
              onDropAt={(to) => {
                if (dragId && dragId !== col.id) props.onMoveColumn(dragId, to);
                setDragId(null);
                setDropIndex(null);
              }}
              onResizeStart={(x) => startResize(col.id, widths[c], x)}
              onAutoFit={() =>
                setManualWidths((m) => {
                  const next = { ...m };
                  delete next[col.id];
                  return next;
                })
              }
            />
          ))}
        </div>

        <div className="absolute start-0" style={{ top: HEADER_H + start * ROW_H, width: totalWidth, minWidth: "100%" }}>
          {rows}
        </div>

        {total === 0 && (
          <div className="sticky start-0 flex h-48 w-full max-w-[100vw] items-center justify-center text-sm text-muted-foreground">
            {dataset.rows.length === 0 ? "This sheet has no rows." : "No rows match your search."}
          </div>
        )}
      </div>
    </div>
  );
}

const RowIndexCell = memo(function RowIndexCell({
  index,
  onDelete,
}: {
  index: number;
  onDelete: (rowIndex: number) => void;
}) {
  return (
    <div
      className="sticky start-0 z-10 flex shrink-0 items-center justify-end gap-1 border-e border-border bg-background px-2 text-xs text-muted-foreground tabular group-hover/row:bg-muted"
      style={{ width: INDEX_W }}
    >
      <button
        type="button"
        onClick={() => onDelete(index)}
        className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100"
        aria-label={t("Delete row {index}", { index: formatCount(index + 1) })}
        title="Delete row"
      >
        <Trash2 className="size-3.5" />
      </button>
      <span>{formatCount(index + 1)}</span>
    </div>
  );
});

interface HeaderCellProps extends DataGridProps {
  columnId: string;
  name: string;
  index: number;
  count: number;
  width: number;
  isDragging: boolean;
  isDropTarget: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOverIndex: (i: number) => void;
  onDropAt: (i: number) => void;
  onResizeStart: (clientX: number) => void;
  onAutoFit: () => void;
}

function HeaderCell(p: HeaderCellProps) {
  const [renaming, setRenaming] = useState(false);
  const [typedName, setDraft] = useState<string>();
  const draft = typedName ?? p.name;
  const left = p.index + (rtl() ? 1 : -1);
  const right = p.index + (rtl() ? -1 : 1);
  // Radix returns focus to the menu trigger on close, which would blur (and
  // immediately commit) the rename input. Skip that when renaming.
  const keepFocus = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusInput = () => {
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  };

  const startRename = () => {
    keepFocus.current = true;
    setDraft(undefined);
    setRenaming(true);
  };
  const commit = () => {
    setRenaming(false);
    if (draft.trim() && draft.trim() !== p.name) p.onRenameColumn(p.columnId, draft);
  };

  return (
    <div
      role="columnheader"
      className={cn(
        "group/head relative flex shrink-0 items-center gap-1 border-e border-border pr-1 pl-1 text-[13px] font-medium select-none",
        p.isDragging && "opacity-40",
        p.isDropTarget && "shadow-[inset_3px_0_0_var(--brand)]",
      )}
      style={{ width: p.width }}
      draggable={!renaming}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", p.columnId);
        p.onDragStart();
      }}
      onDragEnd={p.onDragEnd}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        p.onDragOverIndex(p.index);
      }}
      onDrop={(e) => {
        e.preventDefault();
        p.onDropAt(p.index);
      }}
    >
      <GripVertical className="size-3.5 shrink-0 cursor-grab text-muted-foreground/50 group-hover/head:text-muted-foreground" />
      {renaming ? (
        <input
          ref={inputRef}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Column name"
          className="h-7 min-w-0 flex-1 rounded-md border border-input bg-background px-1.5 text-[13px] outline-none focus:ring-2 focus:ring-brand"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setRenaming(false);
          }}
        />
      ) : (
        <span translate="no" className="min-w-0 flex-1 truncate" title={t("{name} — double-click to rename", { name: p.name })} onDoubleClick={startRename}>
          {p.name}
        </span>
      )}
      <DropdownMenu dir={rtl() ? "rtl" : "ltr"}>
        <DropdownMenuTrigger
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-background"
          aria-label={t("Column options for {name}", { name: p.name })}
        >
          <ChevronDown className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-56"
          onCloseAutoFocus={(e) => {
            if (keepFocus.current) {
              e.preventDefault();
              focusInput();
            }
            keepFocus.current = false;
          }}
        >
          <DropdownMenuLabel className="truncate"><bdi translate="no">{p.name}</bdi></DropdownMenuLabel>
          <DropdownMenuItem onSelect={startRename}>
            <Pencil /> Rename
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => p.onSort(p.columnId, "asc")}>
            <ArrowDownAZ /> Sort A → Z
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => p.onSort(p.columnId, "desc")}>
            <ArrowUpAZ /> Sort Z → A
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => p.onOpenTool("filter", p.columnId)}>
            <Filter /> Filter by this column
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => p.onOpenTool("trim", p.columnId)}>
            <Eraser /> Trim whitespace
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => p.onOpenTool("case", p.columnId)}>
            <CaseSensitive /> Change case
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => p.onOpenTool("replace", p.columnId)}>
            <Replace /> Find &amp; replace
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => p.onOpenTool("phone", p.columnId)}>
            <Phone /> Clean phone numbers
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={left < 0 || left >= p.count} onSelect={() => p.onMoveColumn(p.columnId, left)}>
            <ArrowLeft /> Move left
          </DropdownMenuItem>
          <DropdownMenuItem disabled={right < 0 || right >= p.count} onSelect={() => p.onMoveColumn(p.columnId, right)}>
            <ArrowRight /> Move right
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={p.onAutoFit}>
            <GripVertical /> Reset width
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={p.count === 1} onSelect={() => p.onDeleteColumn(p.columnId)}>
            <Trash2 /> Delete column
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t("Resize {name}", { name: p.name })}
        className="absolute top-0 -end-1 z-10 h-full w-2 cursor-col-resize hover:bg-brand/40"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          p.onResizeStart(e.clientX);
        }}
        onDoubleClick={p.onAutoFit}
      />
    </div>
  );
}
