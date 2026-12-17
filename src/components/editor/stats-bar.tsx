"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { DatasetStats } from "@/lib/data/types";
import { cn } from "@/lib/utils";

const METRICS: { key: keyof DatasetStats; label: string; lowerIsBetter: boolean }[] = [
  { key: "rows", label: "Rows", lowerIsBetter: false },
  { key: "columns", label: "Columns", lowerIsBetter: false },
  { key: "duplicateRows", label: "Duplicate rows", lowerIsBetter: true },
  { key: "emptyRows", label: "Empty rows", lowerIsBetter: true },
  { key: "emptyCells", label: "Empty cells", lowerIsBetter: true },
  { key: "cellsWithExtraSpaces", label: "Extra spaces", lowerIsBetter: true },
];

export function StatsBar({ before, after }: { before: DatasetStats; after: DatasetStats }) {
  return (
    <div className="grid grid-cols-3 gap-px overflow-hidden border-b bg-border sm:grid-cols-6" aria-label="Before and after statistics">
      {METRICS.map((m) => {
        const b = before[m.key];
        const a = after[m.key];
        const delta = a - b;
        const good = delta !== 0 && (m.lowerIsBetter ? delta < 0 : false);
        const neutral = delta !== 0 && !m.lowerIsBetter;
        return (
          <div key={m.key} className="bg-background px-3 py-2.5 sm:px-4">
            <div className="truncate text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{m.label}</div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-lg font-semibold tabular">{a.toLocaleString()}</span>
              {delta !== 0 && (
                <span
                  className={cn(
                    "inline-flex items-center text-xs font-medium tabular",
                    good && "text-emerald-600 dark:text-emerald-400",
                    neutral && "text-muted-foreground",
                    !good && !neutral && "text-amber-600 dark:text-amber-400",
                  )}
                  title={`Was ${b.toLocaleString()}`}
                >
                  {delta < 0 ? <ArrowDownRight className="size-3" /> : <ArrowUpRight className="size-3" />}
                  {Math.abs(delta).toLocaleString()}
                </span>
              )}
            </div>
            <div className="text-[11px] text-muted-foreground tabular">was {b.toLocaleString()}</div>
          </div>
        );
      })}
    </div>
  );
}
