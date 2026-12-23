/** Random dirty tables. Only the tests use them: what holds for some hundred of these should hold for any file. */
import { type Table, tableOf } from "./table";

const kinds: Readonly<Record<string, readonly string[]>> = {
  Name: ["Ada Byron", "ada byron", "Byron, Ada", "Bo  Li", "Cy Ames", "CY AMES", "Zoë Groß", "ZoÃ« GroÃŸ", "O'Brien", "o’brien", " Kit ", "null", "", "José", "Jose", "Anna-Lena", "anna lena", "Null", "HENRY VIII", "a@b"],
  Town: ["New York", "new york", "NEW YORK", " New York", "New-York", "Leeds", "leeds ", "Hove", "Hov", "São Paulo", "SÃ£o Paulo", "Köln", "KÃ¶ln", "n/a", "", "-", "München", "Munchen", "MALMÖ\u00a0centrum", "Unit 7b", "Leeds\nNorth"],
  Phone: ["(212) 555-0143", "212.555.0119", "+1 212 555 0187", "0044 20 7946 0102", "+44 (0)20 7946 0102", "2125550128", "1-617-555-0163", "555-0101", "n/a", "", "212 555 0100 ext. 5", "02079460102", "3 May 2026", "555-0101 / 555-0102", "1234.50"],
  Joined: ["01/15/2026", "3 Feb 2026", "2026-02-28", "03/04/2026", "13.05.2026", "March 22, 2026", "", "n/a", "2026-13-40", "31/12/2025", "12/31/2025", "Tue 5 May 2026", "20260301", "1/2/26", "12/05/45", "2026-03-04T10:00:00Z", "01.02.2026"],
  Dues: ["12", "12.00", "1,234.50", "1.234,50", "€ 5", "$1,200", "", "(45)", "45-", "1 234", "12%", "1,234", "0.5", "n/a", "1e5", "007", "(212)", "5 ‰"],
  Email: ["Ada@Example.org", "ada@example.org", " bo@example.com", "bo@example", "", "CY@EXAMPLE.ORG", "n/a", "See Notes", "N/A"],
  Notes: ["a\nb", '"quoted"', "x,y", ";", "\t", "  ", "\u00a0", "é", "日本", "=1+1", "'", '"', 'a""b', "|", "\u200b", "0012", "-", "tail ", " head", "\ntwo\nlines \n", "« Café »", "=HYPERLINK(\"https://example.org/a\")"],
};

/** The same number always gives the same table. */
export function dirtyTable(seed: number): Table {
  let state = (seed * 7919) % 2147483647;
  const random = (): number => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  const pick = <Value>(list: readonly Value[]): Value => list[Math.floor(random() * list.length)];
  const some = Object.keys(kinds).filter(() => random() < 0.75);
  const names = some.length ? some : ["Name", "Town"];
  const full = (): string[] => names.map((name) => pick(kinds[name]));
  const rows = Array.from({ length: 2 + Math.floor(random() * 40) }, () => (random() < 0.08 ? names.map(() => "") : full()));
  for (let double = 0; double < 3; double += 1) rows.push(pick(rows));
  // Empty lines at the end of a file are not rows, so the last one has something in it.
  return tableOf(names, [...rows, names.map(() => "Last")]);
}
