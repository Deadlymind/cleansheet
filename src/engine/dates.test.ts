import { describe, expect, it } from "vitest";
import { agreedOrder, type DateFormat, readDate, settle, weighDate, writeDate } from "./dates";

const iso = (value: string, inDates = false, order: "day" | "month" = "day"): string | null => {
  const read = readDate(value, inDates);
  return read && writeDate(settle(read, order), "iso", "en", true);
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
    ["2026-03-04T09:05:00Z", "2026-03-04 09:05:00"],
    ["3/14/2026 2:30 PM", "2026-03-14 14:30"],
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
    const order = (values: string[]) => {
      const evidence = { dayFirst: 0, monthFirst: 0 };
      for (const value of values) weighDate(value, 1, evidence);
      return agreedOrder(evidence);
    };
    expect(order(["03/04/2026", "13/04/2026"])).toBe("day");
    expect(order(["03/04/2026", "04/13/2026"])).toBe("month");
    expect(order(["13/04/2026", "04/13/2026"])).toBeNull();
    expect(order(["03/04/2026"])).toBeNull();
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
