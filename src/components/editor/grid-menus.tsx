/** The menus that open in the table: for a column, for cells and for rows. */
import { ArrowDownAZ, ArrowLeftToLine, ArrowRightToLine, ArrowUpZA, ChartColumn, Copy, Eraser, History, MoveHorizontal, Pencil, Scissors, TextCursorInput, Trash2 } from "lucide-react";
import { stepLooks } from "@/components/steps/words";
import { CareSymbol } from "@/components/symbols";
import type { ColumnKind } from "@/engine/profile";
import type { StepKind } from "@/engine/steps";
import type { Column } from "@/engine/table";
import { t } from "@/i18n";
import { counted } from "@/lib/figures";
import type { Item } from "./menu";
import { type Box, cellsIn, type Spot } from "./selection";
import type { ToolKind } from "./tools/start-job";
import type { Desk } from "./use-desk";

const icon = (Icon: typeof Copy) => <Icon size={18} strokeWidth={2.1} aria-hidden="true" />;
const symbol = (kind: StepKind) => <CareSymbol name={stepLooks[kind].symbol} size={22} />;

/** Tools that make sense for one kind of column only. */
const special: Partial<Record<ColumnKind, ToolKind>> = { phone: "phones", date: "dates", number: "numbers" };
/** The tools for a column, the most likely first. */
export function toolsFor(kind: ColumnKind | undefined): readonly ToolKind[] {
  const own = kind && special[kind];
  return [...(own ? [own] : []), "spaces", ...(kind === "text" || kind === undefined ? (["merge", "case"] as const) : []), "replace", "fill", "split", "check"];
}

export function columnMenu(desk: Desk, { id, name }: Column, place: number, rename: () => void): Item[] {
  const tool = (kind: ToolKind, apart = false): Item => ({ id: kind, title: t(stepLooks[kind].name), icon: symbol(kind), run: () => desk.openTool(kind, id), apart });
  const [first, ...rest] = toolsFor(desk.kinds.get(id));
  return [
    { id: "profile", title: t("What is in this column"), icon: icon(ChartColumn), run: () => desk.show({ kind: "column", id }) },
    { id: "rename", title: t("Rename"), icon: icon(TextCursorInput), run: rename },
    { id: "up", title: t("Sort A → Z"), icon: icon(ArrowDownAZ), run: () => desk.add({ kind: "sort", by: [{ column: id, down: false }] }, name), apart: true },
    { id: "down", title: t("Sort Z → A"), icon: icon(ArrowUpZA), run: () => desk.add({ kind: "sort", by: [{ column: id, down: true }] }, name) },
    { id: "filter", title: t("Filter by this column"), icon: symbol("filter"), run: () => desk.openTool("filter", id) },
    tool(first, true),
    ...rest.map((kind) => tool(kind)),
    { id: "left", title: t("Move left"), icon: icon(ArrowLeftToLine), run: () => desk.moveColumn(id, place - 1), disabled: place === 0, apart: true },
    { id: "right", title: t("Move right"), icon: icon(ArrowRightToLine), run: () => desk.moveColumn(id, place + 1), disabled: place === desk.size.columns - 1 },
    { id: "width", title: t("Reset width"), icon: icon(MoveHorizontal), run: () => desk.setWidth(id, null) },
    { id: "delete", title: t("Delete column"), icon: icon(Trash2), run: () => desk.dropColumns([id]), apart: true },
  ];
}

export function rowMenu(desk: Desk, box: Box): Item[] {
  const count = box.bottom - box.top + 1;
  return [
    { id: "copy", title: t("Copy"), icon: icon(Copy), run: desk.copyCells },
    { id: "delete", title: count > 1 ? counted(count, "Delete {count} row", "Delete {count} rows") : t("Delete row"), icon: icon(Trash2), run: () => desk.deleteRows(box) },
  ];
}

export function cellMenu(desk: Desk, box: Box, spot: Spot, edit: () => void): Item[] {
  const many = cellsIn(box) > 1;
  const value = desk.source.row(spot.row)?.cells[spot.column] ?? "";
  const column = desk.shown?.columns[spot.column]?.id ?? "";
  const shown = value.trim() ? `“${value.trim().length > 24 ? `${value.trim().slice(0, 23)}…` : value.trim()}”` : t("(empty)");
  const filter = (keep: boolean) => () => desk.add({ kind: "filter", column, test: "inList", value: "", values: [value], matchCase: false, keep }, desk.nameAt(desk.steps.length)(column));
  return [
    ...(many ? [] : [{ id: "edit", title: t("Edit"), icon: icon(Pencil), run: edit }]),
    { id: "copy", title: t("Copy"), icon: icon(Copy), run: desk.copyCells },
    { id: "cut", title: t("Cut"), icon: icon(Scissors), run: desk.cutCells },
    { id: "clear", title: t("Clear"), icon: icon(Eraser), run: () => desk.fillCells("", box) },
    ...(desk.steps.length ? [{ id: "origin", title: t("Put back what the file says"), icon: icon(History), run: () => desk.putBack(box) }] : []),
    ...(many
      ? []
      : [
          { id: "keep", title: t("Keep only rows with {value}", { value: shown }), icon: symbol("filter"), run: filter(true), apart: true },
          { id: "drop", title: t("Remove rows with {value}", { value: shown }), icon: symbol("rows"), run: filter(false) },
          {
            id: "replace",
            title: t("Replace {value} everywhere", { value: shown }),
            icon: symbol("replace"),
            run: () => desk.openWith({ kind: "replace", columns: [column], find: value.trim() ? value : "", replace: "", matchCase: true, wholeCell: true, pattern: false }),
          },
        ]),
    { id: "row", title: many ? counted(box.bottom - box.top + 1, "Delete {count} row", "Delete {count} rows") : t("Delete row"), icon: icon(Trash2), run: () => desk.deleteRows(box), apart: true },
  ];
}
