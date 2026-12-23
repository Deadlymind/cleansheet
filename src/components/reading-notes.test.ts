import { describe, expect, it } from "vitest";
import { openSource, type Reading, readTable } from "@/engine/read";
import { readingNotes } from "./reading-notes";

const notesOf = async (text: string, reading: Reading = {}) => {
  const source = await openSource("a.csv", new TextEncoder().encode(text));
  return readingNotes((await readTable(source, "", reading, (place) => `Column ${place}`)).found, reading);
};

describe("what is said about how a file was read", () => {
  it("is nothing when there was no question", async () => {
    expect(await notesOf("Name,Town\nAda,Leeds\nBob,York\n")).toEqual([]);
  });
  it("names what could be wrong, until somebody has settled it", async () => {
    const records = "1001,2026-01-03,0\n1002,2026-01-04,12.5\n";
    expect(await notesOf(records)).toEqual(["The first line looks like data, so the columns have numbers instead of names."]);
    expect(await notesOf(records, { heading: 0 })).toEqual([]);
    expect(await notesOf("Size,36,37,38\nRed,5,2,0\nBlue,1,0,4\n")).toEqual(["Line 1 was taken for the headings, but it could be data as well."]);
    expect(await notesOf("Size,36,37,38\nRed,5,2,0\nBlue,1,0,4\n", { heading: 1 })).toEqual([]);
  });
  it("counts what was left out or named", async () => {
    expect(await notesOf("Sales,,\n,,\nName,Name,\nA,B,1\nC,D,2\n")).toEqual(["1 line above the headings was left out.", "1 heading was there twice, so it got a number.", "1 column has no heading, so it got a number."]);
    expect(await notesOf("Name,Town\nAda,Leeds\nBob,York, UK\nCy,Hull, UK\nDi,Bath\nEd,Ely\n")).toEqual(["2 rows have more cells than there are headings, first in line 3. They may stand in the wrong columns."]);
    expect(await notesOf('Name,Town\nAda,Leeds\nBob,"York\nCy,Hull\n')).toEqual([expect.stringContaining("line 3 is never closed")]);
  });
});
