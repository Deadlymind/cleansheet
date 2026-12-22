import { t } from "@/i18n";
import type { Dataset } from "./types";
import Papa from "papaparse";
import * as XLSX from "xlsx";

/** Tiny deterministic PRNG so the sample looks the same on every load. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["olivia", "Liam", "EMMA", "noah", "Ava", "Mateo", "sofia", "Lucas", "Mia", "Ethan", "amelia", "James", "Isla", "OLIVER", "chloe", "Arjun", "Priya", "Yuki", "Lena", "Omar"];
const LAST = ["smith", "García", "JOHNSON", "o'brien", "Müller", "patel", "Nguyen", "ROSSI", "kowalski", "Dubois", "silva", "Kim", "Andersen", "TANAKA", "brown", "Haddad"];
const CITIES = [
  ["New York", "United States", "+1"],
  ["austin", "USA", "+1"],
  ["London", "United Kingdom", "+44"],
  ["manchester", "UK", "+44"],
  ["Mumbai", "India", "+91"],
  ["Berlin", "Germany", "+49"],
  ["TORONTO", "Canada", "+1"],
] as const;
const PLANS = ["Free", "pro", "PRO", "Team", "free", "Enterprise"];

function phoneFor(code: string, r: () => number, i: number): string {
  const d = (n: number) => Array.from({ length: n }, () => Math.floor(r() * 10)).join("");
  const style = i % 7;
  if (code === "+1") {
    const a = `${2 + Math.floor(r() * 8)}${d(2)}`;
    const b = d(3);
    const c = d(4);
    return [`+1 (${a}) ${b}-${c}`, `1-${a}-${b}-${c}`, `(${a}) ${b} ${c}`, `001 ${a} ${b} ${c}`, `${a}.${b}.${c} ext 12`, `+1${a}${b}${c}`, ` ${a}-${b}-${c} `][style];
  }
  if (code === "+44") {
    const n = `7${d(3)} ${d(6)}`;
    return [`+44 ${n}`, `0${n}`, `0044 ${n}`, `+44 (0) 20 ${d(4)} ${d(4)}`, `0${n.replace(" ", "")}`, `+447${d(9)}`, `020 ${d(4)} ${d(4)}`][style];
  }
  if (code === "+91") return [`+91 98${d(3)} ${d(5)}`, `098${d(8)}`, `0091-98${d(8)}`][style % 3];
  return [`+49 30 ${d(8)}`, `030 ${d(8)}`, `0049 (0)30 ${d(7)}`][style % 3];
}

/** A deliberately messy contact list that exercises every cleaning tool. */
export function sampleContactsCsv(): string {
  const r = rng(20261217);
  const header = ["Customer ID", "  First Name ", "last name", "Email", "Phone", "City", "Country", "Plan", "Signup Date", "Notes"];
  const rows: string[][] = [];
  for (let i = 0; i < 64; i++) {
    const first = FIRST[Math.floor(r() * FIRST.length)];
    const last = LAST[Math.floor(r() * LAST.length)];
    const [city, country, code] = CITIES[Math.floor(r() * CITIES.length)];
    const email = `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, "") + (i % 5 === 0 ? "@EXAMPLE.COM" : "@example.com");
    const pad = (s: string) => (i % 4 === 0 ? `  ${s}` : i % 6 === 0 ? `${s}   ` : s);
    const month = String(1 + Math.floor(r() * 12)).padStart(2, "0");
    const day = String(1 + Math.floor(r() * 28)).padStart(2, "0");
    rows.push([
      String(i + 1).padStart(5, "0"),
      pad(first),
      pad(last),
      email,
      phoneFor(code, r, i),
      pad(city),
      country,
      PLANS[Math.floor(r() * PLANS.length)],
      `2025-${month}-${day}`,
      "",
    ]);
  }
  // Exact duplicates, near-duplicates and blank rows.
  const withMess: string[][] = [];
  rows.forEach((row, i) => {
    withMess.push(row);
    if (i % 9 === 3) withMess.push(row.slice());
    if (i % 17 === 8) withMess.push(header.map(() => ""));
    if (i === 20) withMess.push(row.map((v, c) => (c === 3 ? v.toUpperCase() : v)));
  });
  withMess.push(header.map(() => ""));
  return Papa.unparse({ fields: header, data: withMess }, { newline: "\n" });
}

/** A two-sheet workbook, to demonstrate worksheet selection. */
export function sampleWorkbookBuffer(): ArrayBuffer {
  const r = rng(42);
  const regions = ["North", "north ", "SOUTH", "South", "East", "west", "West"];
  const products = ["Desk Lamp", "desk lamp", "Monitor Arm", "USB-C Hub", "Standing Desk", "Ergo Chair"];
  const orders: (string | number)[][] = [["Order ID", "Order Date", "Customer", "Product", "Qty", "Unit Price", "Region", "Rep Phone"]];
  for (let i = 0; i < 48; i++) {
    const p = products[Math.floor(r() * products.length)];
    orders.push([
      `SO-${String(1001 + i).padStart(5, "0")}`,
      `2026-${String(7 + Math.floor(r() * 3)).padStart(2, "0")}-${String(1 + Math.floor(r() * 28)).padStart(2, "0")}`,
      `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`,
      i % 8 === 0 ? `  ${p} ` : p,
      1 + Math.floor(r() * 9),
      Math.round((19 + r() * 480) * 100) / 100,
      regions[Math.floor(r() * regions.length)],
      i % 3 === 0 ? `+44 (0) 161 ${Math.floor(1000 + r() * 8999)} ${Math.floor(1000 + r() * 8999)}` : `0161 ${Math.floor(1000 + r() * 8999)} ${Math.floor(1000 + r() * 8999)}`,
    ]);
    if (i % 11 === 5) orders.push(orders[orders.length - 1].slice());
  }
  const reps: (string | number)[][] = [["Rep", "Region", "Phone", "ZIP", "Email"]];
  const repNames = ["Dana Whitfield", "  Marco Bellini", "AISHA KHAN", "tom o'reilly", "Ines Duarte", "Dana Whitfield"];
  repNames.forEach((name, i) => {
    reps.push([name, regions[i % regions.length], `0${7700 + i * 13} ${900100 + i * 77}`, 2134 + i * 1000, `${name.trim().split(" ")[0].toLowerCase()}@example.com`]);
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(orders), "Q3 Orders");
  const repSheet = XLSX.utils.aoa_to_sheet(reps);
  // ZIP codes stored as numbers with a "00000" format, as Excel users often do.
  for (let row = 1; row < reps.length; row++) {
    const cell = repSheet[XLSX.utils.encode_cell({ r: row, c: 3 })] as XLSX.CellObject | undefined;
    if (cell) cell.z = "00000";
  }
  XLSX.utils.book_append_sheet(wb, repSheet, "Sales Reps");
  return XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
}

export const SAMPLES = [
  {
    id: "contacts",
    name: "messy-contacts.csv",
    title: "Messy contact list",
    description: "65+ rows with duplicates, blank rows, stray spaces, mixed case and international phone numbers.",
  },
  {
    id: "orders",
    name: "q3-sales.xlsx",
    title: "Sales workbook",
    description: "An Excel file with two worksheets, number formats and ZIP codes with leading zeros.",
  },
] as const;

export type SampleId = (typeof SAMPLES)[number]["id"];

// Called only for a file created by sampleFile, never for a user upload.
// Keep names, addresses, phone syntax, codes and numeric/date fields intact.
export function bindSampleLabels(ds: Dataset): Dataset {
  const fields = new Set(["City", "Country", "Plan", "Region", "Product"]);
  const columns = ds.columns.map((col) => ({ ...col, generated: () => t(col.name) }));
  for (const row of ds.rows) {
    ds.columns.forEach(({ id, name }, i) => {
      const value = row[i];
      if (!fields.has(name) || !value.trim()) return;
      const key = value.trim();
      (row.sampleLabels ??= {})[id] = () => value.replace(key, () => t(key));
    });
  }
  return { columns, rows: ds.rows };
}

export function sampleFile(id: SampleId): File {
  if (id === "contacts") {
    return new File([sampleContactsCsv()], "messy-contacts.csv", { type: "text/csv" });
  }
  return new File([sampleWorkbookBuffer()], "q3-sales.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
