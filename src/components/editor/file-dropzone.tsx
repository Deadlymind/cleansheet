"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { ACCEPT_ATTRIBUTE } from "@/lib/data/parse";
import { cn } from "@/lib/utils";

export function FileDropzone({
  onFile,
  busy = false,
  className,
  size = "lg",
}: {
  onFile: (file: File) => void;
  busy?: boolean;
  className?: string;
  size?: "lg" | "md";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  const pick = (files: FileList | null | undefined) => {
    const file = files?.[0];
    if (file) onFile(file);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Upload a CSV or Excel file"
      aria-busy={busy}
      onClick={() => !busy && inputRef.current?.click()}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !busy) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current++;
        setOver(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        if (!busy) pick(e.dataTransfer.files);
      }}
      className={cn(
        "group relative flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border bg-background/60 text-center transition-all outline-none hover:border-brand/60 hover:bg-brand-soft/40 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/20",
        size === "lg" ? "px-6 py-14" : "px-5 py-9",
        over && "scale-[1.01] border-brand bg-brand-soft/60",
        busy && "cursor-progress opacity-80",
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="flex size-12 items-center justify-center rounded-xl bg-brand-soft text-brand ring-1 ring-brand/20 transition-transform group-hover:-translate-y-0.5">
        {busy ? <Loader2 className="size-6 animate-spin" /> : over ? <FileSpreadsheet className="size-6" /> : <Upload className="size-6" />}
      </div>
      <div className="space-y-1">
        <p className="text-base font-medium">
          {busy ? "Reading your file…" : over ? "Drop to open" : "Drop a CSV or Excel file here"}
        </p>
        <p className="text-sm text-muted-foreground">
          or <span className="font-medium text-foreground underline underline-offset-4">browse your files</span> · CSV, TSV, XLSX,
          XLS, ODS up to 100 MB
        </p>
      </div>
    </div>
  );
}
