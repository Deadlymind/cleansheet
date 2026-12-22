import { describe, expect, it } from "vitest";
import { dirtyTable } from "./dirt";
import { type Finding, inspect } from "./findings";
import { profileOf } from "./profile";
import { run } from "./steps";
import { type Table, tableOf } from "./table";

const look = (table: Table): Finding[] => inspect(table, table.columns.map(({ name }, place) => profileOf(table.cells[place], name)));
const members = tableOf(
  ["Member", "Town", "Phone", "Joined", "Dues", "Mail", "Empty"],
  [
    ["Nell Fairweather", "New York", "(212) 555-0143", "2026-01-15", "1,200.50", "nell@example.org", ""],
    ["Nell Fairweather", "New York", "(212) 555-0143", "2026-01-15", "1,200.50", "nell@example.org", ""],
    ["  Otto  Blume", "new york", "212.555.0119", "15 Feb 2026", "80", "OTTO@example.org", ""],
    ["Paz GarcÃ­a", "New-York", "+1 212 555 0187", "02/28/2026", "n/a", "paz@example", ""],
    ["", " ", "", "", "", "", "\u00a0"],
    ["Ida Sommer", "Boston", "12125550163", "3 Mar 2026", "75.00", "ida@example.org", ""],
    ["Ben Achterberg", "Bostn", "212-555-0104", "2026-03-19", "60", "ben@example.org", ""],
    ["Mo Diallo", "Boston", "212 555 0111", "2026-03-20", "60", "mo@example.org", ""],
  ],
);

describe("findings", () => {
  const found = look(members);
  const by = (kind: string) => found.find((one) => one.kind === kind);

  it("lists what is wrong in the order of a wash", () => {
    expect(found.map(({ kind }) => kind)).toEqual(["letters", "spaces", "fillers", "blankRows", "blankColumns", "phones", "dates", "numbers", "emails", "similar", "doubles", "strays"]);
  });
  it("counts exactly what its job changes", () => {
    for (const { job, count, kind } of found) if (job) expect([kind, run(members, { id: "x", ...job }).changed]).toEqual([kind, count]);
  });
  it("keeps its promises in any table", () => {
    for (let seed = 1; seed <= 80; seed += 1) {
      const table = dirtyTable(seed);
      for (const { job, count, unit, kind } of look(table)) {
        // Capitals that a merge will put right are not counted twice, and whoever takes out line breaks trims the column as well.
        if (!job || kind === "case" || kind === "breaks") continue;
        const outcome = run(table, { id: "x", ...job });
        expect([seed, kind, outcome.changed, outcome.unit]).toEqual([seed, kind, count, unit]);
      }
    }
  });
  it("takes three spellings of one town together", () => {
    expect(by("similar")).toMatchObject({ count: 2, ways: 2, ticked: true, doubtful: 1, job: { groups: [{ to: "New York", from: ["new york", "New-York"] }] } });
  });
  it("finds the home of the phone numbers", () => {
    expect(by("phones")).toMatchObject({ ticked: true, job: { home: "1", style: "world" } });
  });
  it("shows what only a person can put right", () => {
    expect(by("strays")).toMatchObject({ job: null, count: 1, samples: [{ before: "paz@example" }] });
  });
  it("finds nothing in a clean table", () => {
    expect(look(tableOf(["Name", "Town", "Age"], [["Ada", "Leeds", "36"], ["Bob", "York", "41"], ["Cy", "Leeds", "41"]]))).toEqual([]);
  });
  it("does not tick what somebody has to decide", () => {
    const dates = look(tableOf(["Day"], [["03/04/2026"], ["2026-05-01"], ["05/06/2026"]]));
    expect(dates).toMatchObject([{ kind: "dates", ticked: false, count: 0, doubtful: 2 }]);
    const numbers = look(tableOf(["Sum"], [["1,234"], ["80"], ["95"]]));
    expect(numbers).toMatchObject([{ kind: "numbers", ticked: false, count: 0, doubtful: 1 }]);
  });
  it("finds addresses that stand in several rows", () => {
    const rows = Array.from({ length: 12 }, (_, index) => [`Person ${index}`, `p${index === 11 ? 3 : index}@example.org`]);
    expect(look(tableOf(["Name", "Mail"], rows)).find(({ kind }) => kind === "sameKey")).toMatchObject({ count: 1, ticked: false });
  });
});
