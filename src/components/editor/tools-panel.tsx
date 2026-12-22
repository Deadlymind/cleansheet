"use client";

import { formatCount } from "@/lib/data/display";
import type { DatasetStats } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { TOOL_GROUPS, type ToolId } from "./tools";

function hintFor(id: ToolId, s: DatasetStats): number | null {
  switch (id) {
    case "duplicates":
      return s.duplicateRows;
    case "emptyRows":
      return s.emptyRows;
    case "emptyColumns":
      return s.emptyColumns;
    case "trim":
      return s.cellsWithExtraSpaces;
    default:
      return null;
  }
}

export function ToolsPanel({ stats, onTool }: { stats: DatasetStats; onTool: (id: ToolId) => void }) {
  return (
    <nav className="space-y-5 p-3" aria-label="Cleaning tools">
      {TOOL_GROUPS.map((group) => (
        <div key={group.label}>
          <div className="px-2 pb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">{group.label}</div>
          <ul className="space-y-0.5">
            {group.tools.map((tool) => {
              const hint = hintFor(tool.id, stats);
              const Icon = tool.icon;
              return (
                <li key={tool.id}>
                  <button
                    type="button"
                    onClick={() => onTool(tool.id)}
                    className={cn(
                      "group flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-start transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      tool.id === "quick" && "bg-brand-soft/70 hover:bg-brand-soft",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground group-hover:text-foreground",
                        tool.id === "quick" && "border-brand/30 text-brand group-hover:text-brand",
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium">{tool.label}</span>
                      <span className="block break-words text-xs text-muted-foreground">{tool.description}</span>
                    </span>
                    {hint !== null && hint > 0 && (
                      <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 tabular dark:text-amber-300">
                        {formatCount(hint)}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
