"use client";

import { t } from "@/i18n";
import { formatCount } from "@/lib/data/display";
import { useId, useState } from "react";
import { Search } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Column } from "@/lib/data/types";

export function ColumnPicker({
  columns,
  value,
  onChange,
  label = "Columns",
}: {
  columns: Column[];
  value: string[];
  onChange: (ids: string[]) => void;
  label?: string;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const selected = new Set(value);
  const allSelected = columns.length > 0 && columns.every((c) => selected.has(c.id));
  const someSelected = !allSelected && value.length > 0;
  const visible = query ? columns.filter((c) => c.name.toLowerCase().includes(query.toLowerCase())) : columns;

  return (
    <fieldset className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <legend className="text-sm font-medium">{label}</legend>
        <span translate="no" className="text-xs text-muted-foreground tabular">
          {t("{selected} of {total} selected", { selected: formatCount(value.length), total: formatCount(columns.length) })}
        </span>
      </div>
      <div className="rounded-lg border">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Checkbox
            id={`${id}-all`}
            checked={allSelected ? true : someSelected ? "indeterminate" : false}
            onCheckedChange={(v) => onChange(v === true ? columns.map((c) => c.id) : [])}
          />
          <Label htmlFor={`${id}-all`} className="text-sm font-normal">
            All columns
          </Label>
          {columns.length > 8 && (
            <div className="relative ms-auto w-40">
              <Search className="pointer-events-none absolute top-1/2 start-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                placeholder="Search columns"
                aria-label="Search columns"
                className="h-7 ps-7 text-xs"
              />
            </div>
          )}
        </div>
        <div className="grid max-h-44 grid-cols-1 gap-x-4 gap-y-1.5 overflow-y-auto p-3 sm:grid-cols-2">
          {visible.map((c) => (
            <div key={c.id} className="flex min-w-0 items-center gap-2">
              <Checkbox
                id={`${id}-${c.id}`}
                checked={selected.has(c.id)}
                onCheckedChange={(v) =>
                  onChange(v === true ? columns.filter((x) => selected.has(x.id) || x.id === c.id).map((x) => x.id) : value.filter((x) => x !== c.id))
                }
              />
              <Label translate="no" htmlFor={`${id}-${c.id}`} className="min-w-0 truncate text-sm font-normal" title={c.name}>
                <bdi translate="no">{c.name}</bdi>
              </Label>
            </div>
          ))}
          {visible.length === 0 && <p className="text-xs text-muted-foreground">No columns match.</p>}
        </div>
      </div>
    </fieldset>
  );
}
