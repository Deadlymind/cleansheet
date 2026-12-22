"use client";

import { locale, rtl, t } from "@/i18n";
import { dimensions, sizeMessage } from "@/lib/data/display";
import { LiveMessage } from "./live-message";
import { useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadCsv, downloadXlsx, type CsvExportOptions } from "@/lib/data/export";
import type { Dataset } from "@/lib/data/types";
import { cn } from "@/lib/utils";

type Format = "csv" | "xlsx";

function FormatCard({
  selected,
  onSelect,
  title,
  hint,
  icon: Icon,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  hint: string;
  icon: typeof FileText;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex min-w-0 items-start gap-2 rounded-xl border p-3 text-start transition-colors hover:bg-muted/60",
        selected && "border-brand bg-brand-soft hover:bg-brand-soft",
      )}
    >
      <Icon className={cn("mt-0.5 size-5", selected ? "text-brand" : "text-muted-foreground")} />
      <span className="grid min-w-0 gap-0.5 break-words">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  );
}

export function ExportDialog({
  open,
  onOpenChange,
  dataset,
  defaultName,
  defaultFormat,
  defaultSheetName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dataset: Dataset;
  defaultName: string;
  defaultFormat: Format;
  defaultSheetName: string;
}) {
  const [format, setFormat] = useState<Format>(defaultFormat);
  const [customName, setName] = useState<string>();
  const name = customName ?? defaultName;
  const [delimiter, setDelimiter] = useState<CsvExportOptions["delimiter"]>(",");
  const [bom, setBom] = useState(true);
  const [customSheet, setSheetName] = useState<string>();
  const sheetName = customSheet ?? defaultSheetName;
  const [detectNumbers, setDetectNumbers] = useState(true);

  const run = () => {
    try {
      const file =
        format === "csv"
          ? downloadCsv(dataset, name, { delimiter, bom })
          : downloadXlsx(dataset, name, { sheetName, detectNumbers });
      toast.success(<LiveMessage message={() => t("Downloaded {file}", { file })} />, {
        description: <LiveMessage message={sizeMessage(dataset)} />,
      });
      onOpenChange(false);
    } catch (err) {
      toast.error(<LiveMessage message="Export failed" />, {
        description: <LiveMessage message={() => locale() === "en" ? (err instanceof Error ? err.message : String(err)) : t("Try a different file format or a shorter file name.")} />,
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <DialogHeader>
            <DialogTitle>Export cleaned data</DialogTitle>
            <DialogDescription translate="no">
              <span className="block">{dimensions(dataset)}</span>
              {t("The file is created on your device; nothing is uploaded.")}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-5 py-1">
            <div className="grid grid-cols-2 gap-2">
              <FormatCard selected={format === "csv"} onSelect={() => setFormat("csv")} title="CSV" hint="Universal, plain text" icon={FileText} />
              <FormatCard selected={format === "xlsx"} onSelect={() => setFormat("xlsx")} title="Excel (.xlsx)" hint="Keeps leading zeros as text" icon={FileSpreadsheet} />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="export-name">File name</Label>
              <div className="flex items-center gap-2">
                <Input dir="auto" id="export-name" value={name} onChange={(e) => setName(e.target.value)} />
                <span dir="ltr" className="text-sm text-muted-foreground">.{format === "csv" ? (delimiter === "\t" ? "tsv" : "csv") : "xlsx"}</span>
              </div>
            </div>

            {format === "csv" ? (
              <div className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="export-delim">Delimiter</Label>
                  <Select dir={rtl() ? "rtl" : "ltr"} value={delimiter} onValueChange={(v) => setDelimiter(v as CsvExportOptions["delimiter"])}>
                    <SelectTrigger id="export-delim" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value=",">Comma ( , )</SelectItem>
                      <SelectItem value=";">Semicolon ( ; ) — common in Europe</SelectItem>
                      <SelectItem value={"\t"}>Tab (TSV)</SelectItem>
                      <SelectItem value="|">Pipe ( | )</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-start gap-2.5">
                  <Checkbox id="export-bom" checked={bom} onCheckedChange={(v) => setBom(v === true)} className="mt-0.5" />
                  <div className="grid gap-0.5">
                    <Label htmlFor="export-bom" className="font-normal">Excel-friendly UTF-8 (BOM)</Label>
                    <p className="text-xs text-muted-foreground">Makes accented characters display correctly when opened in Excel.</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="export-sheet">Worksheet name</Label>
                  <Input dir="auto" id="export-sheet" value={sheetName} maxLength={31} onChange={(e) => setSheetName(e.target.value)} />
                </div>
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="export-numbers"
                    checked={detectNumbers}
                    onCheckedChange={(v) => setDetectNumbers(v === true)}
                    className="mt-0.5"
                  />
                  <div className="grid gap-0.5">
                    <Label htmlFor="export-numbers" className="font-normal">Store plain numbers as numbers</Label>
                    <p className="text-xs text-muted-foreground">
                      Values with leading zeros, a “+” or more than 15 digits always stay text, so phone numbers and IDs are
                      preserved.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim()} className="bg-brand text-brand-foreground hover:bg-brand/90">
              <Download /> <span translate="no" dir="auto">{t("Download {format}", { format: format === "csv" && delimiter === "\t" ? "TSV" : format.toUpperCase() })}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
