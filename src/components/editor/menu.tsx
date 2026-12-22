"use client";
import { type KeyboardEvent, type ReactNode, type Ref, useId, useImperativeHandle, useRef } from "react";

export type Item = {
  id: string;
  /** Shown as it is, so pass it through `t()`. */
  title: string;
  icon?: ReactNode;
  run: () => void;
  disabled?: boolean;
  /** Starts a new group. */
  apart?: boolean;
};
export type MenuHandle = { open: (at: DOMRect) => void };
type ListProps = { id?: string; label: string; items: readonly Item[]; anchor?: () => DOMRect | undefined; ref?: Ref<MenuHandle> };

/** A list of actions that opens at a button or at a place in the table. Arrow keys go through it. */
export function MenuList({ id, label, items, anchor, ref }: ListProps) {
  const list = useRef<HTMLDivElement>(null);
  const spot = useRef<DOMRect | undefined>(undefined);
  useImperativeHandle(
    ref,
    () => ({
      open: (at) => {
        spot.current = at;
        list.current?.showPopover();
      },
    }),
    [],
  );
  const buttons = () => [...(list.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
  const settle = () => {
    const box = anchor?.() ?? spot.current;
    const sheet = list.current;
    if (!box || !sheet) return;
    const { offsetWidth: width, offsetHeight: height } = sheet;
    const left = box.left + width > window.innerWidth - 8 ? box.right - width : box.left;
    const top = box.bottom + 6 + height > window.innerHeight - 8 && box.top - 6 - height > 8 ? box.top - 6 - height : box.bottom + 6;
    sheet.style.left = `${Math.max(8, left)}px`;
    sheet.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
    buttons()[0]?.focus({ preventScroll: true });
  };
  const press = (event: KeyboardEvent<HTMLDivElement>) => {
    const all = buttons();
    const now = all.findIndex((button) => button === document.activeElement);
    const places: Partial<Record<string, number>> = { ArrowDown: (now + 1) % all.length, ArrowUp: (now - 1 + all.length) % all.length, Home: 0, End: all.length - 1 };
    const next = places[event.key];
    if (event.key === "Tab") list.current?.hidePopover();
    if (next === undefined) return;
    event.preventDefault();
    all[next]?.focus();
  };
  return (
    <div ref={list} id={id} popover="auto" role="menu" aria-label={label} className="menu" data-user-content="" onToggle={(event) => (event.newState === "open" ? settle() : undefined)} onKeyDown={press}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          tabIndex={-1}
          disabled={item.disabled}
          data-apart={item.apart || undefined}
          onClick={() => {
            list.current?.hidePopover();
            item.run();
          }}
        >
          {item.icon}
          <span>{item.title}</span>
        </button>
      ))}
    </div>
  );
}

/** A button that opens a menu below it. */
export function MenuButton({ label, items, className = "", children, title }: { label: string; items: readonly Item[]; className?: string; children: ReactNode; title?: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={button} type="button" className={className} popoverTarget={id} aria-haspopup="menu" aria-label={title} title={title}>
        {children}
      </button>
      <MenuList id={id} label={label} items={items} anchor={() => button.current?.getBoundingClientRect()} />
    </>
  );
}
