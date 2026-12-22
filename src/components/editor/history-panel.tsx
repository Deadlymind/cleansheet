"use client";

import { plural } from "@/i18n";
import { display, formatCount } from "@/lib/data/display";
import { Check, Circle, History } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HistoryEntry } from "./use-editor-state";

export function HistoryPanel({
  past,
  present,
  future,
  onJump,
}: {
  past: HistoryEntry[];
  present: HistoryEntry;
  future: HistoryEntry[];
  onJump: (id: number) => void;
}) {
  const items = [
    ...past.map((e) => ({ e, state: "past" as const })),
    { e: present, state: "present" as const },
    ...future.map((e) => ({ e, state: "future" as const })),
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-4 pt-4 pb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <History className="size-3.5" /> History
        <span translate="no" className="ms-auto normal-case tabular">{plural(past.length, "{count} step", "{count} steps")}</span>
      </div>
      <ol className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {items.map(({ e, state }, i) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => onJump(e.id)}
              disabled={state === "present"}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-start text-sm transition-colors hover:bg-muted disabled:cursor-default",
                state === "present" && "bg-brand-soft font-medium text-foreground hover:bg-brand-soft",
                state === "future" && "text-muted-foreground/60",
              )}
              title={state === "present" ? "Current state" : "Jump to this step"}
            >
              {state === "future" ? (
                <Circle className="size-3.5 shrink-0" />
              ) : (
                <Check className={cn("size-3.5 shrink-0", state === "present" ? "text-brand" : "text-muted-foreground")} />
              )}
              <span translate="no" className="min-w-0 flex-1 break-words">{display(e.label)}</span>
              <span className="text-[11px] text-muted-foreground tabular">{i === 0 ? "start" : formatCount(i)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
