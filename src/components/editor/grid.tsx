"use client";
import { type KeyboardEvent, type MouseEvent, type PointerEvent, type Ref, useEffect, useEffectEvent, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Pulley } from "@/components/line-parts";
import { columnsOf } from "@/engine/programme";
import { t } from "@/i18n";
import { isWriting } from "@/kit";
import { textFrom } from "@/lib/pasted";
import { vars } from "@/lib/vars";
import type { ShownColumn } from "@/machine/types";
import { useLocale } from "@/use-locale";
import { cellMenu, columnMenu, rowMenu } from "./grid-menus";
import { crumpling } from "./finding-words";
import { GridHead } from "./grid-head";
import { type Across, GridLine } from "./grid-line";
import { columnsShown, heightOf, landing, rowsShown, scrollFor } from "./grid-window";
import { type Item, type MenuHandle, MenuList } from "./menu";
import { at, press, type Selection, type Spot } from "./selection";
import type { Desk, GridHandle } from "./use-desk";
import { narrow, useMedia } from "./use-media";
import { narrowest, widest } from "./widths";

const noColumns: readonly ShownColumn[] = [];
type Look = { top: number; left: number; height: number; width: number };
type Editing = { id: number; column: string; row: number; place: number; text: string };
/** Where to go after a cell was written. "away" is a click somewhere else, which keeps the focus it has. */
type Go = "down" | "right" | "left" | "stay" | "away";
type Drag = { id: string; place: number; x: number; left: number; to: number };

export function Grid({ desk, ref }: { desk: Desk; ref: Ref<GridHandle> }) {
  const language = useLocale();
  const name = useId();
  const { source, seen, shown, report, selection, size, box, search } = desk;
  const scroller = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const menu = useRef<MenuHandle>(null);
  const drag = useRef<Drag | null>(null);
  const settling = useRef(false);
  /** A finger is on the grid, not a mouse. */
  const finger = useRef(false);
  const coarse = useMedia("(pointer: coarse)");
  const small = useMedia(narrow);
  const [look, setLook] = useState<Look>({ top: 0, left: 0, height: 0, width: 0 });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [items, setItems] = useState<{ label: string; list: readonly Item[] }>({ label: "", list: [] });

  const columns = shown?.columns ?? noColumns;
  /** The strip with the row numbers, left of the cloth. */
  const margin = Math.max(small ? 40 : 56, 20 + String(shown?.opened.rows ?? 0).length * 8);
  const rows = { count: size.rows, height: coarse ? 40 : 34 };
  const widths = columns.map(({ id }) => desk.widthOf(id));
  const edges = [0];
  for (const width of widths) edges.push(edges[edges.length - 1] + width);
  const whole = edges[edges.length - 1];
  const down = rowsShown(look.top, look.height, rows);
  const across = columnsShown(look.left, look.width + 80, edges);

  /** Where the scroller stands. Small moves make no difference, so that not every pixel draws the grid anew. */
  const measure = (scroll: HTMLElement) => {
    const coarseness = rows.count * rows.height > heightOf(rows) ? 1 : rows.height * 4;
    const next: Look = {
      top: Math.floor(scroll.scrollTop / coarseness) * coarseness,
      left: Math.floor(scroll.scrollLeft / 80) * 80,
      height: Math.max(0, scroll.clientHeight - (top.current?.offsetHeight ?? 0)),
      width: Math.max(0, scroll.clientWidth - margin),
    };
    // Every pulley of the workspace turns with the line.
    scroll.closest<HTMLElement>(".desk")?.style.setProperty("--turn", `${(scroll.scrollLeft * 1.6).toFixed(1)}deg`);
    setLook((now) => (now.top === next.top && now.left === next.left && now.height === next.height && now.width === next.width ? now : next));
  };
  const resized = useEffectEvent(measure);
  // The browser sends what is pasted to the page when no text field has the focus, so it is caught there.
  const pasted = useEffectEvent((event: ClipboardEvent) => {
    const text = textFrom(event);
    if (!text) return;
    event.preventDefault();
    desk.pasteText(text);
  });
  useEffect(() => {
    const scroll = scroller.current;
    if (!scroll) return;
    const watcher = new ResizeObserver(() => resized(scroll));
    watcher.observe(scroll);
    const paste = (event: ClipboardEvent) => pasted(event);
    window.addEventListener("paste", paste, true);
    return () => {
      watcher.disconnect();
      window.removeEventListener("paste", paste, true);
    };
  }, []);
  const version = shown?.version;
  useEffect(() => source.want(down.from, down.to), [source, version, down.from, down.to]);
  // A dropped column stays where it was let go until the table has caught up.
  useLayoutEffect(() => {
    if (!settling.current || !scroller.current) return;
    settling.current = false;
    delete scroller.current.dataset.dragging;
  }, [version]);

  const reveal = ({ row, column }: Spot) => {
    const scroll = scroller.current;
    if (!scroll) return;
    const height = scroll.clientHeight - (top.current?.offsetHeight ?? 0);
    const width = scroll.clientWidth - margin;
    if (row >= 0) {
      const next = scrollFor(row, scroll.scrollTop, height, rows);
      if (next !== null) scroll.scrollTop = next;
    }
    const [left, right] = [edges[column] ?? 0, edges[column + 1] ?? 0];
    if (left < scroll.scrollLeft) scroll.scrollLeft = left;
    else if (right > scroll.scrollLeft + width) scroll.scrollLeft = Math.min(left, right - width);
  };
  // A tool may be about columns that are out of sight. When it turns to others, they come into view.
  const step = desk.trial?.step;
  const made = columns.filter(({ state }) => state === "fresh").map(({ id }) => id);
  const about = JSON.stringify(!step || step.kind === "layout" ? [] : made.length ? made : columnsOf(step));
  const settled = desk.effect !== null;
  const brought = useRef<readonly string[]>([]);
  const bring = useEffectEvent((ids: readonly string[]) => {
    const places = ids.flatMap((id) => (brought.current.includes(id) ? [] : [columns.findIndex((column) => column.id === id)])).filter((place) => place >= 0);
    if (places.length) for (const column of [Math.max(...places), Math.min(...places)]) reveal({ row: -1, column });
    // Columns grow when the first answer comes in, so until then they are looked for once more.
    if (settled || !ids.length) brought.current = ids;
  });
  useEffect(() => bring(JSON.parse(about) as string[]), [about, settled]);
  const select = (next: Selection) => {
    desk.select(next);
    reveal(next.active);
  };
  const focus = () => scroller.current?.focus({ preventScroll: true });

  const edit = (spot: Spot, text?: string) => {
    const row = source.row(spot.row);
    const column = columns[spot.column];
    if (!row || !column || !desk.mayEdit()) return;
    reveal(spot);
    setEditing({ id: row.id, column: column.id, row: spot.row, place: spot.column, text: text ?? row.cells[spot.column] });
  };
  const finish = (value: string | null, go: Go) => {
    if (!editing) return;
    setEditing(null);
    if (value !== null && value !== source.row(editing.row)?.cells[editing.place]) desk.editCells([{ row: editing.id, column: editing.column, value }]);
    if (go === "away") return;
    if (go !== "stay") select(press(at(editing.row, editing.place), { key: { down: "ArrowDown", right: "ArrowRight", left: "ArrowLeft" }[go], shift: false, jump: false }, size, 1) ?? selection);
    focus();
  };
  const rename = (id: string, value: string | null, away: boolean) => {
    setRenaming(null);
    if (value !== null) desk.renameColumn(id, value);
    if (!away) focus();
  };
  const startRename = (id: string) => {
    const place = columns.findIndex((column) => column.id === id);
    if (place < 0 || !desk.mayEdit()) return;
    reveal({ row: -1, column: place });
    setRenaming(id);
  };
  useImperativeHandle(ref, () => ({ focus, reveal, edit: () => edit(selection.active), rename: startRename }));

  /** The cell under a point of the screen, or the nearest one. */
  const spotAt = (x: number, y: number): Spot => {
    const scroll = scroller.current;
    const layer = scroll?.querySelector(".grid-rows")?.getBoundingClientRect();
    if (!scroll || !layer) return { row: 0, column: 0 };
    const view = scroll.getBoundingClientRect();
    const inside = x - layer.left - margin;
    let column = 0;
    while (column < columns.length - 1 && edges[column + 1] <= inside) column += 1;
    const last = view.top + scroll.clientHeight;
    const row = down.from + Math.floor((Math.max(view.top + (top.current?.offsetHeight ?? 0) - rows.height, Math.min(last + rows.height - 1, y)) - layer.top) / rows.height);
    return { row: Math.max(0, Math.min(rows.count - 1, row)), column };
  };
  const openMenu = (label: string, list: readonly Item[], rect: DOMRect) => {
    // The menu has to hold its new entries before it can tell how large it is.
    flushSync(() => setItems({ label, list }));
    menu.current?.open(rect);
  };
  const openColumnMenu = (place: number, rect: DOMRect) => {
    const column = columns[place];
    if (!column) return;
    desk.select(at(-1, place, "columns"));
    openMenu(t("Column options for {name}", { name: column.name }), columnMenu(desk, column, place, () => startRename(column.id)), rect);
  };

  /* Pointing */

  const onNumbers = (x: number) => x < (scroller.current?.getBoundingClientRect().left ?? 0) + margin;
  const pressCells = (event: PointerEvent<HTMLDivElement>) => {
    finger.current = event.pointerType !== "mouse";
    if (finger.current || event.button || !rows.count) return;
    const spot = spotAt(event.clientX, event.clientY);
    const kind = onNumbers(event.clientX) ? "rows" : "cells";
    const anchor = event.shiftKey ? selection.anchor : spot;
    desk.select({ kind, anchor, active: spot });
    event.currentTarget.setPointerCapture(event.pointerId);
    const last = { x: event.clientX, y: event.clientY };
    const layer = event.currentTarget;
    const move = (to: globalThis.PointerEvent) => Object.assign(last, { x: to.clientX, y: to.clientY });
    let now = spot;
    // Asked again and again, so that the table scrolls on while the pointer rests outside of it.
    const timer = setInterval(() => {
      const next = spotAt(last.x, last.y);
      if (next.row === now.row && next.column === now.column) return;
      now = next;
      desk.select({ kind, anchor, active: next });
      reveal(kind === "rows" ? { row: next.row, column: selection.active.column } : next);
    }, 30);
    const stop = () => {
      clearInterval(timer);
      layer.removeEventListener("pointermove", move);
      layer.removeEventListener("pointerup", stop);
      layer.removeEventListener("pointercancel", stop);
    };
    layer.addEventListener("pointermove", move);
    layer.addEventListener("pointerup", stop);
    layer.addEventListener("pointercancel", stop);
  };
  /** A finger selects with a tap, and opens the cell with a second one. */
  const tapCells = (event: MouseEvent<HTMLDivElement>) => {
    if (!finger.current || !rows.count) return;
    const onNumber = onNumbers(event.clientX);
    const spot = spotAt(event.clientX, event.clientY);
    const again = selection.kind === "cells" && selection.active.row === spot.row && selection.active.column === spot.column;
    if (again && !onNumber) edit(spot);
    else desk.select({ kind: onNumber ? "rows" : "cells", anchor: spot, active: spot });
  };
  const cellMenuAt = (event: MouseEvent<HTMLDivElement>) => {
    if (event.shiftKey || !rows.count || isWriting(event.target)) return;
    event.preventDefault();
    const spot = spotAt(event.clientX, event.clientY);
    const onNumber = onNumbers(event.clientX);
    const inside = box && spot.row >= box.top && spot.row <= box.bottom && spot.column >= box.left && spot.column <= box.right;
    if (!inside || (onNumber && selection.kind !== "rows")) flushSync(() => desk.select({ kind: onNumber ? "rows" : "cells", anchor: spot, active: spot }));
    const rect = new DOMRect(event.clientX, event.clientY, 0, 0);
    if (onNumber || (inside && selection.kind === "rows")) openMenu(t("Row options"), rowMenu(desk, inside && box ? box : { top: spot.row, bottom: spot.row, left: 0, right: columns.length - 1 }), rect);
    else openMenu(t("Cell options"), cellMenu(desk, inside && box ? box : { top: spot.row, bottom: spot.row, left: spot.column, right: spot.column }, spot, () => edit(spot)), rect);
  };

  const headOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(".grid-head") : null);
  const doOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>("[data-do]")?.dataset.do : undefined);
  const pressHead = (event: PointerEvent<HTMLDivElement>) => {
    const head = headOf(event.target);
    const what = doOf(event.target);
    const scroll = scroller.current;
    if (!head || !scroll || event.button) return;
    const [id, place] = [head.dataset.id ?? "", Number(head.dataset.place)];
    if (what === "grip") {
      const layer = event.target as HTMLElement;
      layer.setPointerCapture(event.pointerId);
      const [x, before] = [event.clientX, widths[place]];
      const move = (to: globalThis.PointerEvent) => desk.setWidth(id, Math.max(narrowest, Math.min(widest, before + to.clientX - x)));
      const stop = () => {
        layer.removeEventListener("pointermove", move);
        layer.removeEventListener("pointerup", stop);
        layer.removeEventListener("pointercancel", stop);
      };
      layer.addEventListener("pointermove", move);
      layer.addEventListener("pointerup", stop);
      layer.addEventListener("pointercancel", stop);
    } else if (what === "peg") {
      if (!desk.mayEdit()) return;
      (event.target as Element).setPointerCapture(event.pointerId);
      drag.current = { id, place, x: event.clientX, left: scroll.scrollLeft, to: place };
      scroll.dataset.dragging = "";
      for (const [key, value] of [["--from", place], ["--to", place], ["--drag", "0px"], ["--room", `${widths[place]}px`]] as const) scroll.style.setProperty(key, String(value));
    }
  };
  const moveHead = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    const scroll = scroller.current;
    if (!held || !scroll) return;
    const view = scroll.getBoundingClientRect();
    // At the edge the line runs on.
    if (event.clientX > view.right - 48) scroll.scrollLeft += 14;
    else if (event.clientX < view.left + margin + 24) scroll.scrollLeft -= 14;
    const by = event.clientX - held.x + scroll.scrollLeft - held.left;
    held.to = landing(held.place, by, edges);
    scroll.style.setProperty("--drag", `${by}px`);
    scroll.style.setProperty("--to", String(held.to));
  };
  const dropHead = () => {
    const held = drag.current;
    const scroll = scroller.current;
    drag.current = null;
    if (!held || !scroll) return;
    focus();
    if (held.to === held.place) {
      delete scroll.dataset.dragging;
      return;
    }
    scroll.style.setProperty("--drag", `${held.to > held.place ? edges[held.to + 1] - edges[held.place + 1] : edges[held.to] - edges[held.place]}px`);
    settling.current = true;
    desk.moveColumn(held.id, held.to);
  };
  const clickHead = (event: MouseEvent<HTMLDivElement>) => {
    const head = headOf(event.target);
    const what = doOf(event.target);
    if (!head || isWriting(event.target)) return;
    const place = Number(head.dataset.place);
    if (what === "menu") return openColumnMenu(place, (event.target as Element).closest("button")?.getBoundingClientRect() ?? head.getBoundingClientRect());
    if (what) return;
    const chosen = selection.kind === "columns" && event.shiftKey ? { ...selection, active: { row: -1, column: place } } : { kind: "columns" as const, anchor: { row: -1, column: place }, active: { row: -1, column: place } };
    desk.select(chosen);
    // A tool that is being set up is not swept away by a click in the table.
    if (!event.shiftKey && desk.panel?.kind !== "tool" && desk.panel?.kind !== "export" && desk.panel?.kind !== "reading") desk.show({ kind: "column", id: columns[place].id, quiet: true });
  };
  const doubleHead = (event: MouseEvent<HTMLDivElement>) => {
    const id = headOf(event.target)?.dataset.id;
    if (!id) return;
    if (doOf(event.target) === "grip") desk.setWidth(id, null);
    else if (event.target instanceof Element && !doOf(event.target)) startRename(id);
  };

  /* Typing */

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.nativeEvent.isComposing || !columns.length) return;
    const { key, shiftKey, altKey } = event;
    const command = event.ctrlKey || event.metaKey;
    const { row, column } = selection.active;
    const act = (what: () => void) => {
      event.preventDefault();
      what();
    };
    if (altKey) {
      if (key === "ArrowLeft" || key === "ArrowRight") act(() => columns[column] && desk.moveColumn(columns[column].id, column + (key === "ArrowLeft" ? -1 : 1)));
      else if (key === "ArrowDown" && row < 0) act(() => openColumnMenu(column, document.getElementById(`${name}-head-${column}`)?.getBoundingClientRect() ?? new DOMRect()));
      return;
    }
    const next = press(selection, { key, shift: shiftKey, jump: command }, size, Math.max(1, Math.floor(look.height / rows.height) - 1));
    if (next) return act(() => select(next));
    if (command) {
      const letter = key.toLowerCase();
      if (letter === "a") act(() => desk.select({ kind: "cells", anchor: { row: 0, column: 0 }, active: { row: rows.count - 1, column: columns.length - 1 } }));
      else if (letter === "c" && !shiftKey) act(desk.copyCells);
      else if (letter === "x" && !shiftKey) act(desk.cutCells);
      else if (key === " ") act(() => desk.select({ kind: "columns", anchor: { row: -1, column }, active: { row: -1, column } }));
      return;
    }
    if (key === "Enter" || key === "F2") {
      act(() => {
        if (row >= 0) edit(selection.active);
        else if (key === "F2") startRename(columns[column].id);
        else openColumnMenu(column, document.getElementById(`${name}-head-${column}`)?.getBoundingClientRect() ?? new DOMRect());
      });
    } else if (key === "Delete" || key === "Backspace") act(desk.deleteSelected);
    else if (key === "Escape") {
      if (desk.panel?.kind === "tool") act(() => desk.show(null));
      else if (selection.kind !== "cells" || box?.top !== box?.bottom || box?.left !== box?.right) act(() => desk.select(at(row, column)));
      else if (desk.panel) act(() => desk.show(null));
    } else if (key === " ") act(() => (shiftKey ? desk.select({ kind: "rows", anchor: { row, column }, active: { row, column } }) : edit(selection.active)));
    // "/" and "?" belong to the page: they jump to the search and show the shortcuts.
    else if (key.length === 1 && key !== "/" && key !== "?" && row >= 0) act(() => edit(selection.active, key));
  };
  /* Drawing */

  const profiles = useMemo(() => new Map(report?.columns.map(({ id }, place) => [id, report.profiles[place]])), [report]);
  const crumpled = useMemo(() => new Set(report?.findings.flatMap(({ kind, column }) => (column && crumpling.has(kind) ? [column] : []))), [report]);
  const trying = desk.trial?.step != null;
  // As a text, so that rows are only drawn anew when something about their columns is different.
  const key = JSON.stringify([across.from, across.to, columns.slice(across.from, across.to).map(({ id, state }, index) => [id, state, widths[across.from + index], profiles.get(id)?.kind === "number", !trying && crumpled.has(id)])]);
  const drawn = useMemo((): readonly Across[] => {
    const [from, , list] = JSON.parse(key) as [number, number, [string, ShownColumn["state"], number, boolean, boolean][]];
    return list.map(([id, state, width, numeric, crumple], index) => ({ id, state: state ?? undefined, place: from + index, width, numeric, crumpled: crumple }));
  }, [key]);
  const sort = [...desk.steps].reverse().find((step) => step.kind === "sort" && !step.off);
  const [first] = sort?.kind === "sort" ? sort.by : [];
  const lead = edges[across.from] ?? 0;
  const lines = Array.from({ length: Math.max(0, down.to - down.from) }, (_, index) => down.from + index);
  const tall = heightOf(rows);
  const area = box && {
    top: down.offset + (Math.max(box.top, down.from) - down.from) * rows.height,
    height: (Math.min(box.bottom + 1, down.to) - Math.max(box.top, down.from)) * rows.height,
    left: margin + edges[box.left],
    width: edges[box.right + 1] - edges[box.left],
  };
  const { active } = selection;
  const activeShown = active.row < 0 ? drawn.some(({ place }) => place === active.column) : active.row >= down.from && active.row < down.to && active.column >= across.from && active.column < across.to;
  return (
    <>
      <div
        ref={scroller}
        className="grid"
        role="grid"
        tabIndex={0}
        dir="ltr"
        aria-label={t("Table")}
        aria-rowcount={size.rows + 1}
        aria-colcount={columns.length + 1}
        aria-multiselectable="true"
        aria-readonly={desk.trial ? true : undefined}
        aria-activedescendant={activeShown && columns.length ? (active.row < 0 ? `${name}-head-${active.column}` : `${name}-cell-${active.row}-${active.column}`) : undefined}
        data-busy={seen.busy || undefined}
        data-trial={desk.trial ? "" : undefined}
        data-user-content=""
        style={vars({ "--row": `${rows.height}px`, "--margin": `${margin}px`, "--whole": `${whole}px` })}
        onScroll={(event) => measure(event.currentTarget)}
        onKeyDown={keyDown}
      >
        <div className="grid-sheet" style={{ width: margin + whole + 40 }}>
          <div ref={top} className="grid-top" role="rowgroup" onPointerDown={pressHead} onPointerMove={moveHead} onPointerUp={dropHead} onPointerCancel={dropHead} onClick={clickHead} onDoubleClick={doubleHead}>
            <span className="rope" aria-hidden="true" />
            <span className="grid-far" aria-hidden="true">
              <Pulley />
            </span>
            <div className="grid-heads" role="row" aria-rowindex={1}>
              <div className="grid-corner" role="columnheader" aria-colindex={1}>
                <span className="rope" aria-hidden="true" />
                <Pulley />
                <span className="hidden-text">{t("Row")}</span>
              </div>
              {drawn.map(({ id, place, width }, index) => (
                <GridHead
                  key={id}
                  name={`${name}-head-${place}`}
                  column={columns[place]}
                  place={place}
                  width={width}
                  lead={index ? 0 : lead}
                  profile={profiles.get(id)}
                  sorted={first?.column === id ? (first.down ? "down" : "up") : null}
                  chosen={selection.kind === "columns" && box !== null && place >= box.left && place <= box.right}
                  onRename={renaming === id ? (value, away) => rename(id, value, away) : null}
                  language={language}
                />
              ))}
            </div>
          </div>
          <div className="grid-room" style={{ height: tall }}>
            <div className="grid-rows" role="rowgroup" style={{ top: down.offset }} onPointerDown={pressCells} onClick={tapCells} onDoubleClick={(event) => (onNumbers(event.clientX) || isWriting(event.target) ? undefined : edit(spotAt(event.clientX, event.clientY)))} onContextMenu={cellMenuAt}>
              {lines.map((index) => {
                const inside = box !== null && index >= box.top && index <= box.bottom;
                return (
                  <GridLine
                    key={index}
                    name={`${name}-cell-`}
                    row={source.row(index)}
                    index={index}
                    across={drawn}
                    lead={lead}
                    from={inside ? box.left : 1}
                    to={inside ? box.right : 0}
                    search={search}
                    fresh={seen.fresh.size ? seen.fresh : null}
                    wave={seen.wave}
                    delay={seen.fresh.size ? Math.min(40, index - down.from) : 0}
                    language={language}
                  />
                );
              })}
            </div>
            {area && area.height > 0 ? <span className="grid-box" style={area} /> : null}
            {active.row >= down.from && active.row < down.to && columns.length ? (
              <span className="grid-active" style={{ top: down.offset + (active.row - down.from) * rows.height, height: rows.height, left: margin + edges[active.column], width: widths[active.column] }} />
            ) : null}
            {editing ? (
              <div role="row">
                <div role="gridcell" className="grid-editing" style={{ top: down.offset + (editing.row - down.from) * rows.height, left: margin + edges[editing.place], minWidth: widths[editing.place], minHeight: rows.height }}>
                  <CellField key={`${editing.id} ${editing.column}`} text={editing.text} label={t("Edit {name}, row {index}", { name: columns[editing.place]?.name ?? "", index: editing.id + 1 })} onDone={finish} />
                </div>
              </div>
            ) : null}
          </div>
          {columns.length && (rows.count || !search) ? <div className="grid-hem" style={{ width: whole }} aria-hidden="true" /> : null}
        </div>
      </div>
      <MenuList ref={menu} label={items.label} items={items.list} />
    </>
  );
}

/** The cell somebody is writing in. Enter and Tab keep the text and move on, Escape puts the old one back. */
function CellField({ text, label, onDone }: { text: string; label: string; onDone: (value: string | null, go: Go) => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const over = useRef(false);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.setSelectionRange(text.length, text.length);
  }, [text]);
  const done = (value: string | null, go: Go) => {
    if (over.current) return;
    over.current = true;
    onDone(value, go);
  };
  // Closing the page does not take the focus out of the field. What stands in it has to be in the work before that is stored.
  const leave = useEffectEvent(() => {
    const value = field.current?.value;
    if (value !== undefined) flushSync(() => done(value, "away"));
  });
  useEffect(() => {
    const keep = () => leave();
    window.addEventListener("pagehide", keep, true);
    return () => window.removeEventListener("pagehide", keep, true);
  }, []);
  return (
    <textarea
      ref={field}
      className="grid-field"
      defaultValue={text}
      rows={1}
      dir="auto"
      spellCheck={false}
      aria-label={label}
      onPointerDown={(event) => event.stopPropagation()}
      onBlur={(event) => done(event.currentTarget.value, "away")}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        const { value } = event.currentTarget;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          done(null, "stay");
        } else if (event.key === "Tab") {
          event.preventDefault();
          done(value, event.shiftKey ? "left" : "right");
        } else if (event.key === "Enter" && !event.altKey && !event.shiftKey) {
          event.preventDefault();
          done(value, "down");
        } else if (event.key === "Enter" && event.altKey) {
          event.preventDefault();
          event.currentTarget.setRangeText("\n", event.currentTarget.selectionStart, event.currentTarget.selectionEnd, "end");
        } else if (event.key.toLowerCase() === "s" && (event.ctrlKey || event.metaKey)) {
          // The file that is saved now has this text in it.
          flushSync(() => done(value, "stay"));
        }
      }}
    />
  );
}
