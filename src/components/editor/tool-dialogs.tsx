"use client";

import { plural, rtl, t } from "@/i18n";
import { columnMessage, formatCount as fmt, type Message } from "@/lib/data/display";
import { useId, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUp, RotateCcw, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cleanPhoneValue, DEFAULT_PHONE_OPTIONS, parsePrefixList } from "@/lib/data/phone";
import {
  applyColumnLayout,
  buildFindRegex,
  buildRowPredicate,
  CASE_LABELS,
  changeCase,
  cleanPhones,
  countDuplicates,
  countMatches,
  distinctValues,
  FILTER_OPERATORS,
  filterRows,
  findReplace,
  guessPhoneColumns,
  removeDuplicates,
  sortRows,
  trimWhitespace,
  type CaseMode,
  type FilterOperator,
} from "@/lib/data/transforms";
import type { Column, Dataset, TransformResult } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { ColumnPicker } from "./column-picker";
import { TOOLS, type ToolId } from "./tools";

export interface ToolDialogProps {
  dataset: Dataset;
  columnId?: string;
  /** Returns true when the result was applied (something changed). */
  onApply: (result: TransformResult, label: Message) => boolean;
  onClose: () => void;
}

/* ------------------------------------------------------------------------ */
/* Shared pieces                                                              */
/* ------------------------------------------------------------------------ */

function Shell({
  tool,
  children,
  preview,
  canApply = true,
  applyLabel = "Apply",
  onApply,
  onClose,
  wide,
}: {
  tool: ToolId;
  children: ReactNode;
  preview?: ReactNode;
  canApply?: boolean;
  applyLabel?: string;
  onApply: () => void;
  onClose: () => void;
  wide?: boolean;
}) {
  const def = TOOLS[tool];
  const Icon = def.icon;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cn("max-h-[90dvh] overflow-y-auto", wide ? "sm:max-w-2xl" : "sm:max-w-lg")}>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            if (canApply) onApply();
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <Icon className="size-4" />
              </span>
              {def.label}
            </DialogTitle>
            <DialogDescription translate="no">{t(def.description)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-5 py-1">{children}</div>
          {preview && (
            <div className="rounded-lg border border-dashed bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">{preview}</div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="min-h-8 h-auto whitespace-normal py-1.5" disabled={!canApply} translate="no">
              {t(applyLabel)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CheckOption({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5" />
      <div className="grid gap-0.5">
        <Label htmlFor={id} className="text-sm font-normal">
          {label}
        </Label>
        {hint && <p dir={hint.includes("→") ? "ltr" : undefined} className="text-xs whitespace-pre-wrap text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

function ColumnSelect({
  columns,
  value,
  onChange,
  label = "Column",
}: {
  columns: Column[];
  value: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select dir={rtl() ? "rtl" : "ltr"} value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue translate="no" placeholder={t("Choose a column")}><span className="truncate">{columns.find((c) => c.id === value)?.name}</span></SelectValue>
        </SelectTrigger>
        <SelectContent>
          {columns.map((c) => (
            <SelectItem translate="no" key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const initialColumns = (ds: Dataset, columnId?: string) =>
  columnId && ds.columns.some((c) => c.id === columnId) ? [columnId] : ds.columns.map((c) => c.id);

const scope = (ds: Dataset, ids: string[]) => (ids.length === ds.columns.length ? ("all" as const) : ids);

const Before = ({ children }: { children: ReactNode }) => (
  <code className="max-w-full min-w-0 overflow-hidden rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-ellipsis whitespace-pre text-muted-foreground line-through decoration-muted-foreground/40">
    {children}
  </code>
);
const After = ({ children }: { children: ReactNode }) => (
  <code className="max-w-full min-w-0 overflow-hidden rounded bg-brand-soft px-1.5 py-0.5 font-mono text-xs text-ellipsis whitespace-pre text-foreground">{children}</code>
);

/* ------------------------------------------------------------------------ */
/* Remove duplicates                                                          */
/* ------------------------------------------------------------------------ */

export function DuplicatesDialog({ dataset, columnId, onApply, onClose }: ToolDialogProps) {
  const [cols, setCols] = useState(() => initialColumns(dataset, columnId));
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(true);
  const opts = { columnIds: scope(dataset, cols), ignoreCase, ignoreWhitespace };
  const count = useMemo(
    () => countDuplicates(dataset, { columnIds: cols.length === dataset.columns.length ? "all" : cols, ignoreCase, ignoreWhitespace }),
    [dataset, cols, ignoreCase, ignoreWhitespace],
  );
  return (
    <Shell
      tool="duplicates"
      canApply={cols.length > 0}
      applyLabel={count ? plural(count, "Remove {count} row", "Remove {count} rows") : "Apply"}
      onClose={onClose}
      onApply={() => onApply(removeDuplicates(dataset, opts), "Removed duplicate rows") && onClose()}
      preview={
        cols.length === 0 ? (
          "Select at least one column to compare."
        ) : (
          <>
            <span translate="no">{plural(count, "{count} duplicate row found.", "{count} duplicate rows found.")} {t("The first occurrence of each row is kept.")}</span>
          </>
        )
      }
    >
      <ColumnPicker
        columns={dataset.columns}
        value={cols}
        onChange={setCols}
        label="Compare these columns"
      />
      <div className="grid gap-3">
        <CheckOption checked={ignoreWhitespace} onChange={setIgnoreWhitespace} label="Ignore extra spaces" hint="“ Ann ” and “Ann” count as the same value." />
        <CheckOption checked={ignoreCase} onChange={setIgnoreCase} label="Ignore letter case" hint="“ANN@MAIL.COM” and “ann@mail.com” count as the same value." />
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------------ */
/* Trim whitespace                                                            */
/* ------------------------------------------------------------------------ */

export function TrimDialog({ dataset, columnId, onApply, onClose }: ToolDialogProps) {
  const [cols, setCols] = useState(() => initialColumns(dataset, columnId));
  const [collapseSpaces, setCollapse] = useState(true);
  const [removeLineBreaks, setLineBreaks] = useState(false);
  const [removeInvisible, setInvisible] = useState(true);
  const result = useMemo(
    () => trimWhitespace(dataset, { columnIds: cols, collapseSpaces, removeLineBreaks, removeInvisible }),
    [dataset, cols, collapseSpaces, removeLineBreaks, removeInvisible],
  );
  return (
    <Shell
      tool="trim"
      canApply={cols.length > 0}
      onClose={onClose}
      onApply={() => onApply(result, "Trimmed whitespace") && onClose()}
      preview={
        <>
          <span translate="no">{plural(result.changed, "{count} cell will change.", "{count} cells will change.")}</span>
        </>
      }
    >
      <ColumnPicker columns={dataset.columns} value={cols} onChange={setCols} />
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">Leading and trailing spaces are always removed.</p>
        <CheckOption checked={collapseSpaces} onChange={setCollapse} label="Collapse repeated spaces" hint="“New    York” becomes “New York”." />
        <CheckOption checked={removeLineBreaks} onChange={setLineBreaks} label="Replace line breaks with a space" />
        <CheckOption checked={removeInvisible} onChange={setInvisible} label="Remove invisible characters" hint="Zero-width spaces, soft hyphens and non-breaking spaces." />
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------------ */
/* Change case                                                                */
/* ------------------------------------------------------------------------ */

export function CaseDialog({ dataset, columnId, onApply, onClose }: ToolDialogProps) {
  const id = useId();
  const [cols, setCols] = useState(() => initialColumns(dataset, columnId));
  const [mode, setMode] = useState<CaseMode>("title");
  const result = useMemo(() => changeCase(dataset, cols, mode), [dataset, cols, mode]);
  const sample = useMemo(() => {
    const idx = dataset.columns.map((c, i) => (cols.includes(c.id) ? i : -1)).filter((i) => i >= 0);
    for (const row of dataset.rows.slice(0, 500)) {
      for (const c of idx) {
        if (/\p{L}/u.test(row[c])) return { before: row[c], after: result.dataset.rows[dataset.rows.indexOf(row)]?.[c] ?? row[c] };
      }
    }
    return null;
  }, [dataset, cols, result]);
  return (
    <Shell
      tool="case"
      canApply={cols.length > 0}
      onClose={onClose}
      onApply={() => onApply(result, `Changed case to ${CASE_LABELS[mode]}`) && onClose()}
      preview={
        <div className="space-y-1.5">
          <div>
            <span translate="no">{plural(result.changed, "{count} cell will change.", "{count} cells will change.")}</span>
          </div>
          {sample && (
            <div className="flex flex-wrap items-center gap-2">
              <Before>{sample.before}</Before> <ArrowRight className="size-3.5 rtl:rotate-180" /> <After>{sample.after}</After>
            </div>
          )}
        </div>
      }
    >
      <RadioGroup dir={rtl() ? "rtl" : "ltr"} value={mode} onValueChange={(v) => setMode(v as CaseMode)} className="grid grid-cols-2 gap-2">
        {(Object.keys(CASE_LABELS) as CaseMode[]).map((m) => (
          <Label
            key={m}
            htmlFor={`${id}-${m}`}
            className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-normal has-data-[state=checked]:border-brand has-data-[state=checked]:bg-brand-soft"
          >
            <RadioGroupItem id={`${id}-${m}`} value={m} />
            {CASE_LABELS[m]}
          </Label>
        ))}
      </RadioGroup>
      <ColumnPicker columns={dataset.columns} value={cols} onChange={setCols} />
    </Shell>
  );
}

/* ------------------------------------------------------------------------ */
/* Phone numbers                                                              */
/* ------------------------------------------------------------------------ */

export function PhoneDialog({ dataset, columnId, onApply, onClose }: ToolDialogProps) {
  const [cols, setCols] = useState<string[]>(() =>
    columnId ? [columnId] : guessPhoneColumns(dataset).slice(0, 3),
  );
  const [prefixInput, setPrefixInput] = useState("+1");
  const [stripBare, setStripBare] = useState(true);
  const [nationalLength, setNationalLength] = useState("10");
  const [addTrunkZero, setAddTrunkZero] = useState(false);
  const [keepPlus, setKeepPlus] = useState(true);
  const [dropExtension, setDropExtension] = useState(true);

  const options = useMemo(
    () => ({
      ...DEFAULT_PHONE_OPTIONS,
      prefixes: parsePrefixList(prefixInput),
      stripBare,
      nationalLength: Math.max(4, Math.min(15, Number.parseInt(nationalLength, 10) || 10)),
      addTrunkZero,
      keepPlus,
      dropExtension,
    }),
    [prefixInput, stripBare, nationalLength, addTrunkZero, keepPlus, dropExtension],
  );
  const result = useMemo(() => cleanPhones(dataset, cols, options), [dataset, cols, options]);
  const examples = useMemo(() => {
    const idx = dataset.columns.map((c, i) => (cols.includes(c.id) ? i : -1)).filter((i) => i >= 0);
    const seen = new Set<string>();
    const out: { before: string; after: string }[] = [];
    for (const row of dataset.rows) {
      for (const c of idx) {
        const v = row[c];
        if (!v.trim() || seen.has(v)) continue;
        seen.add(v);
        const after = cleanPhoneValue(v, options);
        if (after !== v) out.push({ before: v, after });
        if (out.length >= 5) return out;
      }
    }
    return out;
  }, [dataset, cols, options]);

  return (
    <Shell
      tool="phone"
      wide
      canApply={cols.length > 0}
      onClose={onClose}
      onApply={() => onApply(result, "Cleaned phone numbers") && onClose()}
      preview={
        <div className="space-y-2">
          <div>
            <span translate="no">{plural(result.changed, "{count} phone number will change.", "{count} phone numbers will change.")} {t("Leading zeros are always kept.")}</span>
          </div>
          {examples.length > 0 && (
            <ul className="space-y-1">
              {examples.map((e) => (
                <li key={e.before} className="flex flex-wrap items-center gap-2">
                  <Before>{e.before}</Before> <ArrowRight className="size-3.5 rtl:rotate-180" /> <After>{e.after}</After>
                </li>
              ))}
            </ul>
          )}
        </div>
      }
    >
      <ColumnPicker columns={dataset.columns} value={cols} onChange={setCols} label="Phone columns" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="phone-prefixes">Country codes to remove</Label>
          <Input
            id="phone-prefixes" dir="ltr"
            value={prefixInput}
            inputMode="tel"
            onChange={(e) => setPrefixInput(e.target.value)}
            placeholder="e.g. +1, +44, +91"
          />
          <p className="text-xs text-muted-foreground">
            Separate with commas. Matches “+44…” and “0044…”. Leave empty to only strip formatting.
          </p>
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="phone-length">National number length</Label>
          <Input
            id="phone-length"
            type="number"
            min={4}
            max={15}
            value={nationalLength}
            onChange={(e) => setNationalLength(e.target.value)}
            disabled={!stripBare}
          />
          <p className="text-xs text-muted-foreground">Used to spot codes written without “+”, e.g. 1 555 123 4567.</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <CheckOption checked={stripBare} onChange={setStripBare} label="Also remove codes without “+”" hint="Only when the length matches exactly." />
        <CheckOption checked={addTrunkZero} onChange={setAddTrunkZero} label="Add leading 0 after removing" hint="+44 7911 123456 → 07911123456" />
        <CheckOption checked={keepPlus} onChange={setKeepPlus} label="Keep “+” on other countries" hint="+33 1 23 45 67 89 → +33123456789" />
        <CheckOption checked={dropExtension} onChange={setDropExtension} label="Drop extensions" hint="“555-0100 ext. 12” → 5550100" />
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------------ */
/* Find & replace                                                             */
/* ------------------------------------------------------------------------ */

export function ReplaceDialog({ dataset, columnId, onApply, onClose }: ToolDialogProps) {
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [cols, setCols] = useState(() => initialColumns(dataset, columnId));
  const [matchCase, setMatchCase] = useState(false);
  const [wholeCell, setWholeCell] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const opts = { find, replace, columnIds: scope(dataset, cols), matchCase, wholeCell, useRegex };
  const re = buildFindRegex(opts);
  const error = typeof re === "string" && (find !== "" || wholeCell) ? re : null;
  const matches = useMemo(
    () => countMatches(dataset, { find, replace, columnIds: cols, matchCase, wholeCell, useRegex }),
    [dataset, find, replace, cols, matchCase, wholeCell, useRegex],
  );
  const ready = typeof re !== "string" && cols.length > 0;
  return (
    <Shell
      tool="replace"
      canApply={ready && matches > 0}
      applyLabel={matches ? plural(matches, "Replace in {count} cell", "Replace in {count} cells") : "Replace"}
      onClose={onClose}
      onApply={() => onApply(findReplace(dataset, opts), find === "" ? "Filled empty cells" : () => t("Replaced “{value}”", { value: find })) && onClose()}
      preview={
        error ? (
          <span translate="no" className="text-destructive">{error}</span>
        ) : !ready ? (
          wholeCell ? "Leave “Find” empty to fill every empty cell." : "Type the text you want to find."
        ) : (
          <>
            <span translate="no">{plural(matches, "{count} matching cell.", "{count} matching cells.")}</span>
          </>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="fr-find">Find</Label>
          <Input id="fr-find" autoFocus value={find} onChange={(e) => setFind(e.target.value)} placeholder={wholeCell ? "(empty cells)" : "Text to find"} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="fr-replace">Replace with</Label>
          <Input id="fr-replace" value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Leave empty to delete" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <CheckOption checked={matchCase} onChange={setMatchCase} label="Match case" />
        <CheckOption checked={wholeCell} onChange={setWholeCell} label="Match entire cell" />
        <CheckOption checked={useRegex} onChange={setUseRegex} label="Regular expression" hint="Use $1 for groups." />
      </div>
      <ColumnPicker columns={dataset.columns} value={cols} onChange={setCols} />
    </Shell>
  );
}

/* ------------------------------------------------------------------------ */
/* Filter rows                                                                */
/* ------------------------------------------------------------------------ */

export function FilterDialog({ dataset, columnId, onApply, onClose }: ToolDialogProps) {
  const [col, setCol] = useState(columnId ?? dataset.columns[0]?.id ?? "");
  const [operator, setOperator] = useState<FilterOperator>("inList");
  const [value, setValue] = useState("");
  const [selection, setSelection] = useState<{ source: Dataset; values: string[] }>({ source: dataset, values: [] });
  // A sample may change language while the filter is open. Carry the selection
  // through by matching the same rows, including values that split or merge.
  const values = useMemo(() => {
    const { source, values } = selection;
    if (source.rows === dataset.rows || !values.length) return values;
    const index = source.columns.findIndex((c) => c.id === col);
    const wanted = new Set(values);
    const translated = new Set<string>();
    source.rows.forEach((row, i) => {
      if (wanted.has(row[index])) translated.add(dataset.rows[i][index]);
    });
    return Array.from(translated);
  }, [selection, dataset, col]);
  const setValues = (next: string[]) => setSelection({ source: dataset, values: next });
  const [query, setQuery] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [mode, setMode] = useState<"keep" | "remove">("keep");

  // All of them: with a cap, search could not find a value past it and "Select all" dropped the rows beyond it.
  const distinct = useMemo(() => distinctValues(dataset, col, Infinity), [dataset, col]);
  const visibleValues = query ? distinct.filter((d) => d.value.toLowerCase().includes(query.toLowerCase())) : distinct;
  const opts = useMemo(
    () => ({ columnId: col, operator, value, values, matchCase: operator === "inList" ? true : matchCase, mode }),
    [col, operator, value, values, matchCase, mode],
  );
  const matching = useMemo(() => {
    const p = buildRowPredicate(dataset, opts);
    if (!p) return 0;
    let n = 0;
    for (const row of dataset.rows) if (p(row)) n++;
    return n;
  }, [dataset, opts]);
  const remaining = mode === "keep" ? matching : dataset.rows.length - matching;
  const needsValue = FILTER_OPERATORS.find((o) => o.value === operator)?.needsValue ?? false;
  const valid = !!col && (operator === "inList" ? values.length > 0 : !needsValue || value !== "");
  const filterColumn = dataset.columns.find((c) => c.id === col);
  const selectedValues = new Set(values);

  return (
    <Shell
      tool="filter"
      wide
      canApply={valid}
      applyLabel={valid ? (mode === "keep" ? plural(matching, "Keep {count} row", "Keep {count} rows") : plural(matching, "Remove {count} row", "Remove {count} rows")) : "Apply filter"}
      onClose={onClose}
      onApply={() => onApply(filterRows(dataset, opts), columnMessage("Filtered rows by “{name}”", filterColumn)) && onClose()}
      preview={
        valid ? (
          <>
            <span translate="no">{t("Matching rows: {matching} of {total}. Remaining rows: {remaining}.", {
              matching: fmt(matching), total: fmt(dataset.rows.length), remaining: fmt(remaining),
            })}</span>
          </>
        ) : operator === "inList" ? (
          "Tick one or more values above."
        ) : (
          "Enter a value to compare with."
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ColumnSelect
          columns={dataset.columns}
          value={col}
          onChange={(v) => {
            setCol(v);
            setValues([]);
          }}
        />
        <div className="grid gap-2">
          <Label htmlFor="filter-op">Condition</Label>
          <Select dir={rtl() ? "rtl" : "ltr"} value={operator} onValueChange={(v) => setOperator(v as FilterOperator)}>
            <SelectTrigger id="filter-op" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTER_OPERATORS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {operator === "inList" ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium">Values</span>
            <div className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="xs" onClick={() => setValues(visibleValues.map((d) => d.value))}>
                Select all
              </Button>
              <Button type="button" variant="ghost" size="xs" onClick={() => setValues([])}>
                Clear
              </Button>
            </div>
          </div>
          <div className="rounded-lg border">
            <div className="relative border-b p-2">
              <Search className="pointer-events-none absolute top-1/2 start-4 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder="Search values" aria-label="Search values" className="h-8 ps-7" />
            </div>
            <div className="max-h-52 overflow-y-auto p-1">
              {visibleValues.slice(0, 500).map((d) => (
                <label
                  key={d.value}
                  className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                >
                  <Checkbox
                    checked={selectedValues.has(d.value)}
                    onCheckedChange={(v) =>
                      setValues(v === true ? [...values, d.value] : values.filter((x) => x !== d.value))
                    }
                  />
                  <span translate="no" dir="auto" className={cn("min-w-0 flex-1 truncate whitespace-pre", d.value === "" && "text-muted-foreground italic")}>
                    {d.value === "" ? t("(empty)") : d.value}
                  </span>
                  <Badge variant="secondary" className="tabular">
                    {fmt(d.count)}
                  </Badge>
                </label>
              ))}
              {visibleValues.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">No values match.</p>}
              {visibleValues.length > 500 && (
                <p className="px-2 py-2 text-xs text-muted-foreground">Showing the 500 most common values. Use search to find others.</p>
              )}
            </div>
          </div>
        </div>
      ) : (
        needsValue && (
          <div className="grid gap-2">
            <Label htmlFor="filter-value">Value</Label>
            <Input id="filter-value" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Value to compare" />
          </div>
        )
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <RadioGroup dir={rtl() ? "rtl" : "ltr"} value={mode} onValueChange={(v) => setMode(v as "keep" | "remove")} className="flex flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <RadioGroupItem id="filter-keep" value="keep" />
            <Label htmlFor="filter-keep" className="font-normal">Keep matching rows</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem id="filter-remove" value="remove" />
            <Label htmlFor="filter-remove" className="font-normal">Remove matching rows</Label>
          </div>
        </RadioGroup>
        {operator !== "inList" && <CheckOption checked={matchCase} onChange={setMatchCase} label="Match case" />}
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------------ */
/* Sort                                                                       */
/* ------------------------------------------------------------------------ */

export function SortDialog({ dataset, columnId, onApply, onClose }: ToolDialogProps) {
  const [col, setCol] = useState(columnId ?? dataset.columns[0]?.id ?? "");
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const sortColumn = dataset.columns.find((c) => c.id === col);
  return (
    <Shell
      tool="sort"
      canApply={!!col}
      applyLabel="Sort rows"
      onClose={onClose}
      onApply={() => onApply(sortRows(dataset, col, dir), columnMessage("Sorted by “{name}”", sortColumn)) && onClose()}
      preview="Numbers sort by value, text sorts naturally (item 2 before item 10). Empty cells go last."
    >
      <ColumnSelect columns={dataset.columns} value={col} onChange={setCol} label="Sort by" />
      <RadioGroup dir={rtl() ? "rtl" : "ltr"} value={dir} onValueChange={(v) => setDir(v as "asc" | "desc")} className="flex flex-wrap gap-4">
        <div className="flex items-center gap-2">
          <RadioGroupItem id="sort-asc" value="asc" />
          <Label htmlFor="sort-asc" className="font-normal">Ascending (A → Z, 0 → 9)</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem id="sort-desc" value="desc" />
          <Label htmlFor="sort-desc" className="font-normal">Descending (Z → A, 9 → 0)</Label>
        </div>
      </RadioGroup>
    </Shell>
  );
}

/* ------------------------------------------------------------------------ */
/* Manage columns                                                             */
/* ------------------------------------------------------------------------ */

export function ColumnsDialog({ dataset, onApply, onClose }: ToolDialogProps) {
  const [draft, setItems] = useState(() => dataset.columns.map((c) => ({ ...c, deleted: false })));
  const items = draft.map((item) => item.generated ? { ...item, name: item.generated() } : item);
  const kept = items.filter((i) => !i.deleted);
  const move = (index: number, delta: number) => {
    setItems((cur) => {
      const next = cur.slice();
      const target = index + delta;
      if (target < 0 || target >= next.length) return cur;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };
  const update = (index: number, patch: Partial<(typeof items)[number]>) =>
    setItems((cur) => cur.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  const emptyName = kept.some((i) => i.name.trim() === "");

  return (
    <Shell
      tool="columns"
      wide
      canApply={kept.length > 0 && !emptyName}
      applyLabel="Apply changes"
      onClose={onClose}
      onApply={() => onApply(applyColumnLayout(dataset, kept.map(({ id, name }) => ({ id, name }))), "Updated columns") && onClose()}
      preview={
        kept.length === 0 ? (
          <span className="text-destructive">Keep at least one column.</span>
        ) : emptyName ? (
          <span className="text-destructive">Column names cannot be empty.</span>
        ) : (
          <>
            <span translate="no">{t("Columns kept: {kept} of {total}. Tip: you can also drag column headers in the grid.", {
              kept: fmt(kept.length), total: fmt(items.length),
            })}</span>
          </>
        )
      }
    >
      <div className="flex justify-end">
        <Button type="button" variant="ghost" size="sm" onClick={() => setItems(dataset.columns.map((c) => ({ ...c, deleted: false })))}>
          <RotateCcw /> Reset
        </Button>
      </div>
      <ol className="max-h-[50dvh] space-y-1.5 overflow-y-auto pe-1">
        {items.map((item, i) => {
          const original = dataset.columns.find((c) => c.id === item.id)?.name;
          return (
            <li key={item.id} className={cn("flex items-center gap-2 rounded-lg border bg-background p-1.5", item.deleted && "bg-muted/50")}>
              <span className="w-6 text-end text-xs text-muted-foreground tabular">{fmt(i + 1)}</span>
              <Input
                value={item.name}
                disabled={item.deleted}
                aria-label={t("Name of column {index}", { index: fmt(i + 1) })}
                onChange={(e) => update(i, { name: e.target.value, generated: undefined })}
                className={cn("h-8 flex-1", item.deleted && "line-through")}
              />
              {original !== item.name && !item.deleted && (
                <Badge variant="outline" className="hidden sm:inline-flex" title={t("Originally “{name}”", { name: original ?? "" })}>
                  renamed
                </Badge>
              )}
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown />
              </Button>
              <Button
                type="button"
                variant={item.deleted ? "outline" : "ghost"}
                size="icon-sm"
                aria-label={item.deleted ? "Restore column" : "Delete column"}
                title={item.deleted ? "Restore column" : "Delete column"}
                onClick={() => update(i, { deleted: !item.deleted })}
                className={cn(!item.deleted && "text-muted-foreground hover:text-destructive")}
              >
                {item.deleted ? <RotateCcw /> : <Trash2 />}
              </Button>
            </li>
          );
        })}
      </ol>
    </Shell>
  );
}

export const TOOL_DIALOGS: Partial<Record<ToolId, (p: ToolDialogProps) => ReactNode>> = {
  duplicates: DuplicatesDialog,
  trim: TrimDialog,
  case: CaseDialog,
  phone: PhoneDialog,
  replace: ReplaceDialog,
  filter: FilterDialog,
  sort: SortDialog,
  columns: ColumnsDialog,
};
