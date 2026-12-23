import { describe, expect, it } from "vitest";
import { addUp, decimalIn, numberDefaults, type NumberFormat, readNumber, toNumber, writeNumber } from "./numbers";

const write = (value: string, format: Partial<NumberFormat> = {}, agreed: "." | "," | null = null): string | null => {
  const read = readNumber(value);
  return read && writeNumber(read, { ...numberDefaults, ...format }, agreed);
};

describe("reading numbers", () => {
  it.each([
    ["1234.5", "1234.5"],
    ["1,234.50", "1234.50"],
    ["1.234,50", "1234.50"],
    ["1 234,50", "1234.50"],
    ["1'234.50", "1234.50"],
    ["12,34,567", "1234567"],
    ["1.234.567", "1234567"],
    ["$1,234.50", "1234.50"],
    ["-$5", "-5"],
    ["(1,234.50)", "-1234.50"],
    ["($5.00)", "-5.00"],
    ["$(1,234.50)", "-1234.50"],
    ["12,5", "12.5"],
    ["€ 12", "12"],
    ["12 EUR", "12"],
    ["45 %", "45"],
    [".5", "0.5"],
    ["-0.00", "0.00"],
    ["1.5e-7", "1.5e-7"],
    ["12-", "-12"],
  ])("reads %s as %s", (value, wanted) => {
    expect(write(value)).toBe(wanted);
  });
  it.each(["00042", "1,23,4", "12 apples", "+442079460123", "1234567890123456", "1.2.3", "", "-", "A12", "5 (3)", "Total (5)", "12.13.2026", "1 2 3"])("leaves %s alone", (value) => {
    expect(readNumber(value)).toBeNull();
  });
  it("does not guess what 1,234 means", () => {
    expect(write("1,234")).toBeNull();
    expect(write("1,234", {}, ".")).toBe("1234");
    expect(write("1,234", {}, ",")).toBe("1.234");
    expect(write("1,234", { reading: "." })).toBe("1234");
  });
  it("learns the sign from the rest of the column", () => {
    const sign = (values: string[]) => decimalIn(values.map((value) => [value, 1]));
    expect(sign(["1,234", "12.5"])).toBe(".");
    expect(sign(["1.234", "12,5"])).toBe(",");
    expect(sign(["1.234.567"])).toBe(",");
    expect(sign(["1,234", "56"])).toBeNull();
    expect(sign(["12,5", "12.5"])).toBeNull();
  });
});

describe("writing numbers", () => {
  it("never goes through floating point", () => {
    expect(write("0.10")).toBe("0.10");
    expect(write("12345678901.125", { places: 2 })).toBe("12345678901.13");
    expect(write("0.995", { places: 2 }, ".")).toBe("1.00");
    expect(write("999.5", { places: 0 })).toBe("1000");
    expect(write("2", { places: 2 })).toBe("2.00");
  });
  it("groups thousands and keeps signs of currency when asked", () => {
    expect(write("1234567.5", { thousands: "," })).toBe("1,234,567.5");
    expect(write("1234567.5", { thousands: ".", decimal: "," })).toBe("1.234.567,5");
    expect(write("-$1,234.50", { units: true, thousands: "," })).toBe("-$1,234.50");
    expect(write("12,50 €", { units: true })).toBe("12.50 €");
  });
  it("gives a value for sorting and adding up, the way the column writes its numbers", () => {
    expect(["1,234", "1.234", "12.5", "(5)", "1.5e3"].map((value) => toNumber(value, "."))).toEqual([1234, 1.234, 12.5, -5, 1500]);
    expect(["1,234", "1.234", "12,5", "1.000.000", "1.234,56"].map((value) => toNumber(value, ","))).toEqual([1.234, 1234, 12.5, 1000000, 1234.56]);
    // Nobody knows yet what 1,234 means here, while 12.5 is clear.
    expect(["1,234", "1.234", "12.5", "text"].map((value) => toNumber(value, null))).toEqual([null, null, 12.5, null]);
  });
  it("adds up only what is clear and of one kind", () => {
    const sum = (values: string[]) => {
      const counts = values.map((value) => [value, 1] as const);
      return addUp(counts, decimalIn(counts)).sum;
    };
    // By hand: 999.50 + 1234 + 2500 + 12.50 + 1000000
    expect(sum(["999,50", "1.234", "2.500", "12,5", "1.000.000"])).toBe(1004746);
    expect(sum(["$5", "7", "-$2.50", "n/a", ""])).toBe(9.5);
    expect(sum(["10%", "2.5%"])).toBe(12.5);
    expect([["$5", "€7"], ["10%", "7"], ["USD 5", "$7"], ["1,234", "5"], ["a", ""], []].map(sum)).toEqual([null, null, null, null, null, null]);
  });
  it("tells brackets from a minus", () => {
    expect(readNumber("(212)")).toMatchObject({ minus: true, odd: true });
    expect(readNumber("12-")).toMatchObject({ minus: true, odd: true });
    expect(readNumber("-12")).toMatchObject({ minus: true, odd: false });
  });
});
