import { describe, expect, it } from "vitest";
import { type DateFormat, type DateWish, daysOf, habitsOf, likelyDay, moment, readDate, writeDate } from "./dates";

const iso = (value: string, inDates = false, order: "day" | "month" = "day"): string | null => {
  const read = readDate(value, inDates);
  return read && writeDate(daysOf(read, habitsOf([]), { order })[0], "iso", "en", true);
};
/** Everything the first of these values can mean beside the others. */
const meanings = (values: string[], wish: DateWish = { order: "auto" }): string[] => {
  const read = readDate(values[0]);
  return read ? daysOf(read, habitsOf(values), wish).map((day) => writeDate(day, "iso", "en", false)) : [];
};

describe("reading dates", () => {
  it.each([
    ["2026-03-04", "2026-03-04"],
    ["2026/3/4", "2026-03-04"],
    ["13/02/2026", "2026-02-13"],
    ["02/13/2026", "2026-02-13"],
    ["4.3.26", "2026-03-04"],
    ["4 Mar 2026", "2026-03-04"],
    ["March 4th, 2026", "2026-03-04"],
    ["Mar-4-2026", "2026-03-04"],
    ["Wed, 4 Mar 2026", "2026-03-04"],
    ["4. März 2026", "2026-03-04"],
    ["4 mars 2026", "2026-03-04"],
    ["4 de marzo de 2026", "2026-03-04"],
    ["4 марта 2026", "2026-03-04"],
    ["2026年3月4日", "2026-03-04"],
    ["04-Mar-99", "1999-03-04"],
    ["2026-03-04T09:05:00Z", "2026-03-04 09:05:00Z"],
    ["2026-03-04T09:05:00.123+0530", "2026-03-04 09:05:00.123+05:30"],
    ["2026-03-04 09:05 UTC", "2026-03-04 09:05Z"],
    ["2026-03-04 09:05:07,5", "2026-03-04 09:05:07.5"],
    ["3/14/2026 2:30 PM", "2026-03-14 14:30"],
    ["29/02/00", "2000-02-29"],
  ])("reads %s", (value, wanted) => {
    expect(iso(value)).toBe(wanted);
  });
  it.each(["2026-02-30", "31/04/2026", "hello", "12.5", "3/4", "99/99/9999", "2026-13-01", "Room 4 2026", "", "4 Foo 2026", "555-01-2026"])("does not take %s for a date", (value) => {
    expect(readDate(value)).toBeNull();
  });
  it("reads the numbers Excel uses only inside a column of dates", () => {
    expect(readDate("46085")).toBeNull();
    expect(iso("46085", true)).toBe("2026-03-04");
    expect(iso("20260304", true)).toBe("2026-03-04");
  });
  it("says when day and month could be swapped", () => {
    expect(readDate("03/04/2026")).toMatchObject({ sure: false, first: 3, second: 4 });
    expect(readDate("04/04/2026")).toMatchObject({ sure: true, month: 4, day: 4 });
    expect(iso("03/04/2026", false, "day")).toBe("2026-04-03");
    expect(iso("03/04/2026", false, "month")).toBe("2026-03-04");
  });
  it("learns the order from the clear dates of a column", () => {
    expect(meanings(["03/04/2026", "13/04/2026"])).toEqual(["2026-04-03"]);
    expect(meanings(["03/04/2026", "04/13/2026"])).toEqual(["2026-03-04"]);
    const both = ["2026-04-03", "2026-03-04"];
    expect(meanings(["03/04/2026", "13/04/2026", "04/13/2026"])).toEqual(both);
    expect(meanings(["03/04/2026"])).toEqual(both);
    expect(meanings(["03/04/2026"], { order: "auto", usual: "month" })).toEqual(["2026-03-04"]);
  });
  it("puts the day first between dots, unless the column shows that it is the month", () => {
    expect(meanings(["03.04.2026"])).toEqual(["2026-04-03"]);
    expect(meanings(["03.04.2026", "12.31.2025"])).toEqual(["2026-03-04"]);
    expect(meanings(["03.04.2026", "12.31.2025", "31.12.2025"])).toEqual(["2026-04-03", "2026-03-04"]);
    // Somebody has said that 03/04 starts with the month. That does not turn 03.04 around.
    expect(meanings(["03.04.2026", "05/06/2026"], { order: "month" })).toEqual(["2026-04-03"]);
    expect(meanings(["05/06/2026", "03.04.2026"], { order: "month" })).toEqual(["2026-05-06"]);
    expect(meanings(["03.04.2026", "05.06.2026"], { order: "month" })).toEqual(["2026-03-04"]);
  });
  it("finds the century of a short year in the other dates", () => {
    expect(meanings(["13/05/45", "3 March 1961", "1978-06-09"])).toEqual(["1945-05-13"]);
    expect(meanings(["2/13/38", "3 March 1961", "1978-06-09"])).toEqual(["1938-02-13"]);
    expect(meanings(["13/05/45", "2/3/61", "9/6/78"])).toEqual(["1945-05-13"]);
    expect(meanings(["13/05/45", "2041-02-03", "2049-06-09"])).toEqual(["2045-05-13"]);
    expect(meanings(["13/05/12", "1908-02-03", "1931-06-09"])).toEqual(["1912-05-13"]);
    expect(meanings(["13/05/26", "2024-02-03"])).toEqual(["2026-05-13"]);
    expect(meanings(["13/05/99", "2024-02-03"])).toEqual(["1999-05-13"]);
    expect(meanings(["13/05/05", "1988-02-03", "1999-06-09"])).toEqual(["2005-05-13"]);
  });
  it("does not guess a century that nothing shows", () => {
    expect(meanings(["13/05/45"])).toEqual(["1945-05-13", "2045-05-13"]);
    expect(meanings(["13/05/45", "2024-02-03"])).toEqual(["1945-05-13", "2045-05-13"]);
    expect(meanings(["13/05/60", "2024-02-03"])).toEqual(["1960-05-13", "2060-05-13"]);
    expect(meanings(["13/05/45", "2024-02-03"], { order: "auto", century: "1900" })).toEqual(["1945-05-13"]);
    expect(meanings(["13/05/45", "2024-02-03"], { order: "auto", century: "2000" })).toEqual(["2045-05-13"]);
    expect(meanings(["13/05/12"], { order: "auto", century: "1900" })).toEqual(["2012-05-13"]);
    expect(meanings(["13/05/77"], { order: "auto", century: "2000" })).toEqual(["1977-05-13"]);
    // Two questions at once
    expect(meanings(["03/04/45"])).toEqual(["1945-04-03", "1945-03-04", "2045-04-03", "2045-03-04"]);
  });
  it("gives every date one place for sorting", () => {
    const place = (value: string, others: string[] = []) => {
      const read = readDate(value, true);
      return read && writeDate(likelyDay(read, habitsOf([value, ...others])), "iso", "en", true);
    };
    expect(place("03/04/45")).toBe("1945-04-03");
    expect(place("03/04/26", ["04/13/2026"])).toBe("2026-03-04");
    const at = (value: string) => moment(likelyDay(readDate(value)!, habitsOf([])));
    // Noon is half a day. 10:00 in Karachi is 05:00 in London.
    expect(at("1970-01-02 12:00")).toBe(1.5);
    expect(at("2026-03-04T10:00:00+05:00")).toBeCloseTo(at("2026-03-04T05:00:00Z"), 9);
    expect(at("2026-03-04T10:00:00-02:30")).toBeCloseTo(at("2026-03-04T12:30:00Z"), 9);
    expect(at("2026-03-04 10:00:00.250")).toBeGreaterThan(at("2026-03-04 10:00:00"));
  });
});

describe("writing dates", () => {
  const day = { year: 2026, month: 3, day: 4, time: "09:05" };
  it.each<[DateFormat, string, string]>([
    ["iso", "en", "2026-03-04"],
    ["dmy/", "en", "04/03/2026"],
    ["mdy/", "en", "03/04/2026"],
    ["dmy.", "en", "04.03.2026"],
    ["dmy-", "en", "04-03-2026"],
    ["long", "en", "4 March 2026"],
    ["long", "de", "4. März 2026"],
  ])("writes %s in %s", (format, language, wanted) => {
    expect(writeDate(day, format, language, false)).toBe(wanted);
  });
  it("keeps the time when asked", () => {
    expect(writeDate(day, "iso", "en", true)).toBe("2026-03-04 09:05");
  });
});
