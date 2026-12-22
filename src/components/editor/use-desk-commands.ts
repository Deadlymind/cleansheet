"use client";
import { stepLooks } from "@/components/steps/words";
import { t } from "@/i18n";
import { useCommands } from "@/kit";
import { toolGroups } from "./desk-bar";
import type { Desk } from "./use-desk";

type Commands = Parameters<typeof useCommands>[0];

/** Nothing else has the focus, so a key is meant for the table. */
const atTable = () => document.activeElement === document.body || document.activeElement?.closest(".grid") != null;

/** Everything the workspace can do, for the command palette, the list of shortcuts and the keyboard. */
export function useDeskCommands(desk: Desk, find: () => void): void {
  const { file, shown, selection } = desk;
  const open = Boolean(shown);
  const [fileGroup, editGroup, tableGroup] = [t("File"), t("Edit"), t("Table")];
  const column = shown?.columns[selection.active.column];
  const list: Commands = [
    { id: "open", title: t("Open another file"), group: fileGroup, keys: "mod+o", run: file.intake.pick },
    { id: "paste", title: t("Paste a table"), group: fileGroup, run: file.openCopied, also: "clipboard cells excel spreadsheet" },
    { id: "save", title: t("Download the clean file"), group: fileGroup, keys: "mod+s", run: desk.download, when: open, also: "export save csv xlsx excel" },
    { id: "export", title: t("Choose a format and download"), group: fileGroup, keys: "mod+shift+s", run: () => desk.show({ kind: "export" }), when: open, also: "export csv tsv xlsx json excel" },
    { id: "copy-table", title: t("Copy the table"), group: fileGroup, run: desk.copyTable, when: open, also: "clipboard" },
    { id: "changes", title: t("Save a list of all changes"), group: fileGroup, run: desk.saveChanges, when: open && desk.steps.length > 0, also: "log report audit history" },
    { id: "last", title: t("Back to {name}", { name: file.last ?? "" }), group: fileGroup, run: file.goBack, when: file.last !== null },
    { id: "reading", title: t("How this file is read"), group: fileGroup, run: () => desk.show({ kind: "reading" }), also: "encoding separator delimiter headings" },
    { id: "restore", title: t("Restore original data"), group: fileGroup, run: desk.restore, when: desk.steps.length > 0 },
    { id: "undo", title: t("Undo"), group: editGroup, keys: "mod+z", run: desk.canUndo ? desk.undo : undefined, whileWriting: false },
    { id: "redo", title: t("Redo"), group: editGroup, keys: ["mod+shift+z", "mod+y"], run: desk.canRedo ? desk.redo : undefined, whileWriting: false },
    { id: "find", title: t("Search rows"), group: editGroup, keys: "mod+f", run: find, when: open },
    { id: "wash", title: t("Wash this table"), group: t("Wash"), keys: "mod+enter", run: desk.wash, when: open && desk.panel?.kind !== "tool", also: "quick clean" },
    { id: "programme", title: t("Wash programme"), group: t("Wash"), run: () => desk.show({ kind: "programme" }), also: "history steps findings" },
    { id: "programmes", title: t("Saved programmes"), group: t("Wash"), run: () => desk.show({ kind: "programmes" }), also: "recipe macro" },
    ...toolGroups.flatMap(({ tools }) => tools.map((kind): Commands[number] => ({ id: `tool-${kind}`, title: t(stepLooks[kind].name), group: t("Tools"), run: () => desk.startTool(kind), when: open }))),
    // The table itself listens to these. Editing and clearing also work while nothing has the focus, the others are only listed.
    { id: "edit", title: t("Edit the cell"), group: tableGroup, keys: ["enter", "f2"], run: desk.editCell, when: open && selection.active.row >= 0, onlyKeys: true },
    { id: "copy", title: t("Copy"), group: tableGroup, keys: "mod+c", when: open },
    { id: "cut", title: t("Cut"), group: tableGroup, keys: "mod+x", when: open },
    { id: "paste-cells", title: t("Paste"), group: tableGroup, keys: "mod+v", when: open },
    { id: "clear", title: t("Clear cells, or delete selected rows and columns"), group: tableGroup, keys: "delete", run: () => atTable() && desk.deleteSelected(), when: open, onlyKeys: true },
    { id: "rename", title: t("Rename the column"), group: tableGroup, run: () => column && desk.renameHere(column.id), when: Boolean(column) },
    { id: "select-all", title: t("Select all"), group: tableGroup, keys: "mod+a", when: open },
    { id: "select-row", title: t("Select the row"), group: tableGroup, keys: "shift+space", when: open },
    { id: "select-column", title: t("Select the column"), group: tableGroup, keys: "mod+space", when: open },
    { id: "move-left", title: t("Move the column left"), group: tableGroup, keys: "alt+left", when: open },
    { id: "move-right", title: t("Move the column right"), group: tableGroup, keys: "alt+right", when: open },
  ];
  useCommands(list);
}
