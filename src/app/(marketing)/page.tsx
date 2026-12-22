import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CaseSensitive,
  Columns3,
  Copy,
  Download,
  Eraser,
  FileSpreadsheet,
  Filter,
  Hash,
  Layers,
  Lock,
  Phone,
  Replace,
  Rows3,
  ShieldCheck,
  Undo2,
  Upload,
  WandSparkles,
  Zap,
} from "lucide-react";
import { HeroDropzone } from "@/components/landing/hero-dropzone";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { siteConfig } from "@/lib/site";

const features = [
  { icon: Copy, title: "Remove duplicates", text: "Compare whole rows or just the columns you choose, ignoring case and stray spaces." },
  { icon: Rows3, title: "Drop empty rows & columns", text: "Clear out blank records and unused columns in a single click." },
  { icon: Eraser, title: "Trim whitespace", text: "Strip leading, trailing and doubled spaces, line breaks and invisible characters." },
  { icon: Phone, title: "Clean phone numbers", text: "Normalise formatting and remove country codes like +1 or +44, keeping leading zeros." },
  { icon: CaseSensitive, title: "Fix capitalisation", text: "Convert to UPPERCASE, lowercase, Title Case or Sentence case per column." },
  { icon: Replace, title: "Find & replace", text: "Replace text, whole cells or regex patterns, and fill empty cells in bulk." },
  { icon: Filter, title: "Filter rows", text: "Keep or remove rows by picking values or using conditions like contains or greater than." },
  { icon: Columns3, title: "Rename, reorder, delete", text: "Drag column headers, rename inline, or reshape everything in the column manager." },
  { icon: Undo2, title: "Undo, redo & restore", text: "Go back to an earlier step in your history or restore the original data." },
  { icon: BarChart3, title: "Before & after stats", text: "See rows, duplicates, blanks and messy cells shrink as you clean." },
  { icon: Layers, title: "Excel worksheets", text: "Open .xlsx, .xls and .ods workbooks and switch between worksheets." },
  { icon: Download, title: "Export CSV or Excel", text: "Download clean CSV, TSV or XLSX files, with Excel-friendly encoding." },
];

const steps = [
  { icon: Upload, title: "Drop your file", text: "CSV or Excel, up to 100 MB. It opens instantly in the browser." },
  { icon: WandSparkles, title: "Clean it up", text: "Use Quick clean or pick individual tools. Every step can be undone." },
  { icon: Download, title: "Export", text: "Download the cleaned file as CSV or XLSX. Your original stays untouched." },
];

const messy = [
  ["  olivia ", "SMITH", "+1 (555) 201-3344", "00042"],
  ["Liam", "garcía", "001 555 987 6543", "00043"],
  ["", "", "", ""],
  ["  olivia ", "SMITH", "+1 (555) 201-3344", "00042"],
  ["EMMA", "o'brien  ", "+44 7911 123456", "00044"],
];
const clean = [
  ["Olivia", "Smith", "5552013344", "00042"],
  ["Liam", "García", "5559876543", "00043"],
  ["Emma", "O'brien", "07911123456", "00044"],
];

function MiniTable({ rows, tone }: { rows: string[][]; tone: "before" | "after" }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card text-[12px] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-1 border-b bg-muted/50 px-3 py-2">
        <span dir="auto" className="break-all font-medium">{tone === "before" ? "contacts.csv" : "contacts-cleaned.csv"}</span>
        <span
          className={
            tone === "before"
              ? "rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
              : "rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand"
          }
        >
          {tone === "before" ? "5 rows · messy" : "3 rows · clean"}
        </span>
      </div>
      <table className="w-full table-fixed">
        <thead className="text-start text-muted-foreground">
          <tr className="border-b">
            {["First", "Last", "Phone", "ID"].map((h) => (
              <th key={h} className="break-words px-3 py-1.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody translate="no" className="font-mono">
          {rows.map((r, i) => (
            <tr key={i} className="border-b last:border-0">
              {r.map((v, j) => (
                <td key={j} dir="ltr" className="truncate px-3 py-1.5 whitespace-pre">
                  {v === "" ? <span className="text-muted-foreground/40">—</span> : v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any (web browser)",
  description: siteConfig.description,
  url: siteConfig.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: features.map((f) => f.title),
};

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
          <div className="space-y-7">
            <div className="inline-flex items-center gap-2 rounded-full border bg-background/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
              <ShieldCheck className="size-3.5 text-brand" /> Free · No sign-up · Runs in your browser
            </div>
            <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Clean messy spreadsheets <span className="text-brand">in seconds.</span>
            </h1>
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              CleanSheet removes duplicates and blank rows, trims stray spaces, fixes phone numbers and capitalisation, and
              exports a tidy CSV or Excel file. Your data never leaves your device.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="min-h-11 h-auto whitespace-normal bg-brand px-5 text-base text-brand-foreground hover:bg-brand/90">
                <Link href="/editor/">
                  Open the editor <ArrowRight className="rtl:rotate-180" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="min-h-11 h-auto whitespace-normal px-5 text-base">
                <Link href="/editor/?sample=contacts">Try with sample data</Link>
              </Button>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Lock className="size-4" /> No uploads
              </li>
              <li className="flex items-center gap-1.5">
                <FileSpreadsheet className="size-4" /> CSV, XLSX, XLS, ODS
              </li>
              <li className="flex items-center gap-1.5">
                <Hash className="size-4" /> Leading zeros kept
              </li>
            </ul>
          </div>
          <div className="rounded-3xl border bg-background/70 p-3 shadow-xl shadow-black/5 backdrop-blur-sm dark:shadow-black/40">
            <HeroDropzone />
          </div>
        </div>
      </section>

      {/* Before / after */}
      <section className="border-y bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">From chaos to clean in one click</h2>
            <p className="mt-3 text-muted-foreground">
              Quick clean trims whitespace, removes blank rows and columns and drops exact duplicates. Then fine-tune with
              dedicated tools.
            </p>
          </div>
          <div className="grid items-center gap-4 lg:grid-cols-[1fr_auto_1fr]">
            <MiniTable rows={messy} tone="before" />
            <div className="flex justify-center">
              <span className="flex size-10 items-center justify-center rounded-full border bg-background text-brand shadow-sm">
                <ArrowRight className="size-5 rotate-90 lg:rotate-0 lg:rtl:rotate-180" />
              </span>
            </div>
            <MiniTable rows={clean} tone="after" />
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="mb-12 max-w-2xl">
            <p className="text-sm font-medium text-brand">Features</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Everything you need to tidy a spreadsheet</h2>
            <p className="mt-3 text-muted-foreground">
              Use familiar spreadsheet tools to clean up entire rows and columns at once.
            </p>
          </div>
          <div className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="bg-background p-6">
                <div className="mb-4 flex size-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                  <f.icon className="size-4.5" />
                </div>
                <h3 className="font-medium">{f.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="mb-10 text-center text-3xl font-semibold tracking-tight">How it works</h2>
          <ol className="grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl border bg-background p-6">
                <span className="absolute top-6 end-6 text-sm font-medium text-muted-foreground tabular">0{i + 1}</span>
                <s.icon className="mb-4 size-6 text-brand" />
                <h3 className="font-medium">{s.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Privacy */}
      <section>
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-sm font-medium text-brand">Private by design</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Your data never leaves your device</h2>
            <p className="mt-4 text-muted-foreground">
              CleanSheet is a static web app. Files are parsed and transformed by JavaScript running in your browser tab, so
              customer lists, payroll exports and CRM dumps stay on your computer. There is no backend, no database, no
              account and no analytics on your data.
            </p>
            <Button asChild variant="link" className="mt-2 px-0">
              <Link href="/privacy/">
                Read the privacy policy <ArrowRight className="rtl:rotate-180" />
              </Link>
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { icon: Lock, t: "No uploads", d: "Files are read locally with the File API." },
              { icon: Zap, t: "Instant", d: "No waiting on servers. Changes apply immediately." },
              { icon: ShieldCheck, t: "No account", d: "You can use every tool without signing up." },
              { icon: FileSpreadsheet, t: "Original untouched", d: "Exports are new files; your source is never modified." },
            ].map((x) => (
              <div key={x.t} className="rounded-xl border p-5">
                <x.icon className="mb-3 size-5 text-brand" />
                <div className="font-medium">{x.t}</div>
                <div className="mt-1 text-sm text-muted-foreground">{x.d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ teaser */}
      <section className="border-t bg-muted/30">
        <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight">Common questions</h2>
          <dl className="mt-10 space-y-6">
            {faqs.slice(0, 4).map((f) => (
              <div key={f.q} className="rounded-xl border bg-background p-5">
                <dt className="font-medium">{f.q}</dt>
                <dd className="mt-2 text-sm text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 text-center">
            <Button asChild variant="outline">
              <Link href="/faq/">
                See all questions <ArrowRight className="rtl:rotate-180" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-20 text-center sm:px-6">
          <h2 className="text-3xl font-semibold tracking-tight text-balance">Ready to clean your spreadsheet?</h2>
          <p className="max-w-lg text-muted-foreground">Open a file or explore with sample data. It takes seconds and costs nothing.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="min-h-11 h-auto whitespace-normal bg-brand px-5 text-base text-brand-foreground hover:bg-brand/90">
              <Link href="/editor/">
                Open the editor <ArrowRight className="rtl:rotate-180" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-11 h-auto whitespace-normal px-5 text-base">
              <Link href="/editor/?sample=orders">Try an Excel workbook</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
