/** Files to try the app with. Everybody in them is invented, and so are their phone numbers. */
import type { CellObject } from "xlsx";
import { toText } from "./export";
import { type Table, tableOf } from "./table";

/** The same "random" numbers on every visit. */
function dice(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
const picker =
  (roll: () => number) =>
  <T>(list: readonly T[]): T =>
    list[Math.floor(roll() * list.length)];

/* The Odd Sock Society keeps a list of its members, and every branch types it differently. */

export const societyFile = "odd-sock-society.csv";
const societyColumns = ["Member", "Town", "Phone", "Joined", "Odd socks", "Dues", "Email", "Best sock", "Notes"];
const firstMembers: readonly (readonly string[])[] = [
  ["Nell Fairweather", "New York", "(212) 555-0143", "01/15/2026", "7", "12.00", "nell@example.org", "the striped one", ""],
  ["Nell Fairweather", "New York", "(212) 555-0143", "01/15/2026", "7", "12.00", "nell@example.org", "the striped one", ""],
  ["  Otto  Blume", "new york", "212.555.0119", "3 Feb 2026", "12", "12.00", "otto@example.org", "left", ""],
  ["Paz GarcÃ­a", "New-York", "+1 212 555 0187", "2026-02-28", "3", "12.00", "paz@example.org", "still looking", ""],
  ["", "", "", "", "", "", "", "", ""],
  ["Ida Sommer", "Boston", "1-617-555-0163", "03/19/2026", "21", "12.00", "ida@example.org", "wool, green", ""],
  ["Hugo LÃ³pez ", "Boston", "6175550128", "March 22, 2026", "5", "12.00", "hugo@example.org", "the one with the hole", ""],
  ["Otto Blume", "New York", "(212) 555-0119", "02/03/2026", "12", "12.00", "otto@example.org", "left", ""],
  ["Wren Abernathy", "London", "+44 (0)20 7946 0102", "2026-04-02", "9", "12.00", "wren@example.org", "Tuesday", ""],
  ["", " ", "", "", "", "", "", "", ""],
  ["Bea  Okafor", " Chicago ", "312 555 0176", "04/11/2026", "34", "12.00", "bea@example.org", "both of them", ""],
];
/** The part of the list that hangs on the line on the home page. */
export const hangingPart = () => tableOf(societyColumns.slice(0, 6), firstMembers.map((row) => row.slice(0, 6)));

const forenames = "Ada Bo Clem Dov Elsie Finn Greta Hal Inga Jonas Kit Lou Mabel Ned Olive Pip Quentin Rosa Sol Tess Una Viktor Wilma Yann Zelda".split(" ");
const surnames = "Pettigrew Moss O'Brien Vandermeer Quill Hargreaves McAdam Lindqvist Castellanos Brook Thistle Novak Pepper Delacroix Winterbottom Sato Bright Marlowe Finch Ashdown".split(" ");
const towns: readonly { spellings: readonly string[]; code: string }[] = [
  { spellings: ["New York", "New York", "New York", "new york", "NEW YORK", "New-York"], code: "212" },
  { spellings: ["Boston", "Boston", "Boston", "BOSTON", "Bostn"], code: "617" },
  { spellings: ["Chicago", "Chicago", "Chicago", "chicago", "Chicgo"], code: "312" },
  { spellings: ["Philadelphia", "Philadelphia", "Philadelphia", "philadelphia", "Philadelpia"], code: "215" },
  { spellings: ["Providence", "Providence", "providence"], code: "401" },
];
const socks = ["the striped one", "left", "right", "still looking", "wool, green", "Tuesday", "the one with ducks", "argyle", "the grey one", "n/a", "both of them", "it knows what it did", "the one with the hole", "N/A"];
const months = "January February March April May June July August September October November December".split(" ");

/** The whole list, before it is written to a file. */
export function societyTable(rows = 164): Table {
  const roll = dice(4711);
  const pick = picker(roll);
  const list: (readonly string[])[] = [...firstMembers];
  for (let index = 0; list.length < rows; index += 1) {
    const chance = roll();
    if (chance < 0.05) {
      list.push(pick(list));
      continue;
    }
    if (chance < 0.08) {
      list.push(societyColumns.map(() => (roll() < 0.2 ? " " : "")));
      continue;
    }
    const forename = forenames[index % forenames.length];
    const surname = surnames[(index * 7) % surnames.length];
    const name = `${forename} ${surname}`;
    const town = pick(towns);
    const line = String(100 + Math.floor(roll() * 100)).padStart(4, "0");
    const phone = [`(${town.code}) 555-${line}`, `${town.code}.555.${line}`, `+1 ${town.code} 555 ${line}`, `1-${town.code}-555-${line}`, `${town.code}555${line}`, `${town.code}-555-${line} x${1 + Math.floor(roll() * 9)}`][Math.floor(roll() * 6)];
    const month = Math.floor(roll() * 10);
    const day = 1 + Math.floor(roll() * 28);
    const [mm, dd] = [String(month + 1).padStart(2, "0"), String(day).padStart(2, "0")];
    const joined = [`${mm}/${dd}/2026`, `2026-${mm}-${dd}`, `${day} ${months[month].slice(0, 3)} 2026`, `${months[month]} ${day}, 2026`, `${mm}/${dd}/2026`][Math.floor(roll() * 5)];
    const count = Math.floor(1 + roll() * roll() * 60);
    const dues = ["12.00", "12.00", "12", "$12.00", "12.00", "n/a", "24.00", "1,200.00"][Math.floor(roll() * (roll() < 0.1 ? 8 : 6))];
    const mail = `${forename}.${surname}`.toLowerCase().replace(/[^a-z.]/g, "");
    list.push([
      [name, name, name, ` ${name}`, `${forename}  ${surname}`, name.toUpperCase(), name.toLowerCase()][Math.floor(roll() * 7)],
      pick(town.spellings) + (roll() < 0.1 ? " " : ""),
      phone,
      joined,
      String(count),
      dues,
      roll() < 0.12 ? `${mail.toUpperCase()}@EXAMPLE.ORG` : roll() < 0.03 ? `${mail}@example` : `${mail}@example.org`,
      pick(socks),
      "",
    ]);
  }
  return tableOf(societyColumns, list);
}
export const societyCsv = (rows?: number): string => toText(societyTable(rows), ",", false, "\n").join("");

/** What the branches send in each month: the same list, typed a little differently every time. */
export function branchFiles(): { name: string; table: Table; text: string }[] {
  const roll = dice(1965);
  const pick = picker(roll);
  const headings = [
    ["Member", "Town", "Phone", "Joined"],
    ["Member", "Town", "Phone", "Joined"],
    ["member", "town", "phone", "joined"],
    ["Joined", "Member", "Phone", "Town"],
    ["Member ", "TOWN", "Phone", "Joined"],
  ];
  return headings.map((names, file) => {
    const month = String(file + 1).padStart(2, "0");
    const rows: string[][] = [];
    const count = 9 + Math.floor(roll() * 10);
    while (rows.length < count) {
      const chance = roll();
      if (rows.length > 2 && chance < 0.14) rows.push([...pick(rows)]);
      else if (rows.length > 2 && chance < 0.22) rows.push(names.map(() => ""));
      else {
        const town = pick(towns);
        const name = `${pick(forenames)} ${pick(surnames)}`;
        const line = String(100 + Math.floor(roll() * 100)).padStart(4, "0");
        const day = 1 + Math.floor(roll() * 28);
        const cell: Record<string, string> = {
          member: pick([name, name, ` ${name}`, name.replace(" ", "  ")]),
          town: pick(town.spellings),
          phone: pick([`(${town.code}) 555-${line}`, `${town.code}.555.${line}`, `+1 ${town.code} 555 ${line}`, `${town.code}555${line}`]),
          joined: pick([`${month}/${String(day).padStart(2, "0")}/2026`, `2026-${month}-${String(day).padStart(2, "0")}`, `${day} ${months[file].slice(0, 3)} 2026`]),
        };
        rows.push(names.map((heading) => cell[heading.trim().toLowerCase()]));
      }
    }
    const table = tableOf(names, rows);
    return { name: `${months[file].toLowerCase()}.csv`, table, text: toText(table, file === 2 ? ";" : ",", false, "\n").join("") };
  });
}

/* Two more files: an international contact list, and a workbook with two worksheets. */

const contactForenames = ["olivia", "Liam", "EMMA", "noah", "Ava", "Mateo", "sofia", "Lucas", "Mia", "Ethan", "amelia", "James", "Isla", "OLIVER", "chloe", "Arjun", "Priya", "Yuki", "Lena", "Omar"];
const contactSurnames = ["smith", "García", "JOHNSON", "o'brien", "Müller", "patel", "Nguyen", "ROSSI", "kowalski", "Dubois", "silva", "Kim", "Andersen", "TANAKA", "brown", "Haddad"];
const cities = [
  ["New York", "United States", "+1"],
  ["austin", "USA", "+1"],
  ["London", "United Kingdom", "+44"],
  ["manchester", "UK", "+44"],
  ["Mumbai", "India", "+91"],
  ["Berlin", "Germany", "+49"],
  ["TORONTO", "Canada", "+1"],
] as const;
const plans = ["Free", "pro", "PRO", "Team", "free", "Enterprise"];

function contactPhone(code: string, roll: () => number, index: number): string {
  const digits = (count: number) => Array.from({ length: count }, () => Math.floor(roll() * 10)).join("");
  const style = index % 7;
  if (code === "+1") {
    const area = `${2 + Math.floor(roll() * 8)}${digits(2)}`;
    const line = `01${digits(2)}`;
    return [`+1 (${area}) 555-${line}`, `1-${area}-555-${line}`, `(${area}) 555 ${line}`, `001 ${area} 555 ${line}`, `${area}.555.${line} ext 12`, `+1${area}555${line}`, ` ${area}-555-${line} `][style];
  }
  if (code === "+44") {
    const line = `7700 900${digits(3)}`;
    return [`+44 ${line}`, `0${line}`, `0044 ${line}`, `+44 (0) 20 7946 0${digits(3)}`, `0${line.replace(" ", "")}`, `+44${line.replace(" ", "")}`, `020 7946 0${digits(3)}`][style];
  }
  if (code === "+91") return [`+91 98${digits(3)} ${digits(5)}`, `098${digits(8)}`, `0091-98${digits(8)}`][style % 3];
  return [`+49 30 ${digits(8)}`, `030 ${digits(8)}`, `0049 (0)30 ${digits(7)}`][style % 3];
}

export function contactsCsv(): string {
  const roll = dice(20261217);
  const pick = picker(roll);
  const names = ["Customer ID", "  First Name ", "last name", "Email", "Phone", "City", "Country", "Plan", "Signup Date", "Notes"];
  const list: string[][] = [];
  for (let index = 0; index < 64; index += 1) {
    const [first, last] = [pick(contactForenames), pick(contactSurnames)];
    const [city, country, code] = pick(cities);
    const pad = (text: string) => (index % 4 === 0 ? `  ${text}` : index % 6 === 0 ? `${text}   ` : text);
    const [month, day] = [1 + Math.floor(roll() * 12), 1 + Math.floor(roll() * 28)].map((value) => String(value).padStart(2, "0"));
    const mail = `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, "") + (index % 5 ? "@example.com" : "@EXAMPLE.COM");
    const row = [String(index + 1).padStart(5, "0"), pad(first), pad(last), mail, contactPhone(code, roll, index), pad(city), country, pick(plans), `2025-${month}-${day}`, ""];
    list.push(row);
    if (index % 9 === 3) list.push(row);
    if (index % 17 === 8) list.push(names.map(() => ""));
    if (index === 20) list.push(row.map((value, column) => (column === 3 ? value.toUpperCase() : value)));
  }
  list.push(names.map(() => ""));
  return toText(tableOf(names, list), ",", false, "\n").join("");
}

export async function ordersBook(): Promise<Uint8Array<ArrayBuffer>> {
  const XLSX = await import("xlsx");
  const roll = dice(42);
  const pick = picker(roll);
  const four = () => 1000 + Math.floor(roll() * 8999);
  const regions = ["North", "north ", "SOUTH", "South", "East", "west", "West"];
  const products = ["Desk Lamp", "desk lamp", "Monitor Arm", "USB-C Hub", "Standing Desk", "Ergo Chair"];
  const orders: (string | number)[][] = [["Order ID", "Order Date", "Customer", "Product", "Qty", "Unit Price", "Region", "Rep Phone"]];
  for (let index = 0; index < 48; index += 1) {
    const product = pick(products);
    orders.push([
      `SO-${String(1001 + index).padStart(5, "0")}`,
      `2026-${String(7 + Math.floor(roll() * 3)).padStart(2, "0")}-${String(1 + Math.floor(roll() * 28)).padStart(2, "0")}`,
      `${pick(contactForenames)} ${pick(contactSurnames)}`,
      index % 8 ? product : `  ${product} `,
      1 + Math.floor(roll() * 9),
      Math.round((19 + roll() * 480) * 100) / 100,
      pick(regions),
      index % 3 ? `0161 496 0${String(four()).slice(1)}` : `+44 (0) 161 496 0${String(four()).slice(1)}`,
    ]);
    if (index % 11 === 5) orders.push([...orders[orders.length - 1]]);
  }
  const reps: (string | number)[][] = [["Rep", "Region", "Phone", "ZIP", "Email"]];
  ["Dana Whitfield", "  Marco Bellini", "AISHA KHAN", "tom o'reilly", "Ines Duarte", "Dana Whitfield"].forEach((name, index) => {
    reps.push([name, regions[index % regions.length], `07700 ${900100 + index * 77}`, 2134 + index * 1000, `${name.trim().split(" ")[0].toLowerCase()}@example.com`]);
  });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(orders), "Q3 Orders");
  const sheet = XLSX.utils.aoa_to_sheet(reps);
  // Postcodes kept as numbers that only show their first zero, as people often do in Excel.
  for (let row = 2; row <= reps.length; row += 1) (sheet[`D${row}`] as CellObject).z = "00000";
  XLSX.utils.book_append_sheet(book, sheet, "Sales Reps");
  return new Uint8Array(XLSX.write(book, { bookType: "xlsx", type: "array" }) as ArrayBuffer);
}

export type SampleId = "socks" | "contacts" | "orders";
export const sampleNames: Record<SampleId, string> = { socks: societyFile, contacts: "messy-contacts.csv", orders: "q3-sales.xlsx" };
export const isSample = (text: string | null): text is SampleId => text !== null && Object.hasOwn(sampleNames, text);

export async function sampleFile(id: SampleId): Promise<File> {
  if (id === "orders") return new File([await ordersBook()], sampleNames.orders, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  return new File([id === "socks" ? societyCsv() : contactsCsv()], sampleNames[id], { type: "text/csv" });
}
