import { describe, expect, it } from "vitest";
import { counted, share } from "./figures";

describe("numbers in words", () => {
  it("groups the digits of a count", () => {
    expect(counted(1, "{count} row", "{count} rows")).toBe("1 row");
    expect(counted(120_400, "{count} row", "{count} rows")).toBe("120,400 rows");
  });
  it("rounds shares without hiding what is missing", () => {
    expect([share(0, 10), share(1, 1000), share(999, 1000), share(10, 10), share(0, 0)]).toEqual(["0%", "1%", "99%", "100%", "0%"]);
  });
});
