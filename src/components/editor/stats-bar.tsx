"use client";

import { t } from "@/i18n";
import { formatCount } from "@/lib/data/display";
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
            <div className="break-words text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{m.label}</div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
              <span className="text-lg font-semibold tabular">{formatCount(a)}</span>
              {delta !== 0 && (
                <span
                  className={cn(
                    "inline-flex items-center text-xs font-medium tabular",
                    good && "text-emerald-600 dark:text-emerald-400",
                    neutral && "text-muted-foreground",
                    !good && !neutral && "text-amber-600 dark:text-amber-400",
                  )}
                  title={t("Was {value}", { value: formatCount(b) })}
                >
                  {delta < 0 ? <ArrowDownRight className="size-3" /> : <ArrowUpRight className="size-3" />}
                  {formatCount(Math.abs(delta))}
                </span>
              )}
            </div>
            <div className="text-[11px] text-muted-foreground tabular" translate="no">{t("was {value}", { value: formatCount(b) })}</div>
          </div>
        );
      })}
    </div>
  );
}
