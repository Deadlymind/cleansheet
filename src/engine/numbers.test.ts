import { describe, expect, it } from "vitest";
import { agreedDecimal, numberDefaults, type NumberFormat, readNumber, toNumber, weighNumber, writeNumber } from "./numbers";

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
    const sign = (values: string[]) => {
      const evidence = { dot: 0, comma: 0 };
      for (const value of values) weighNumber(value, 1, evidence);
      return agreedDecimal(evidence);
    };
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
  it("gives a value for sorting", () => {
    expect(toNumber("1,234")).toBe(1234);
    expect(toNumber("1.234")).toBe(1.234);
    expect(toNumber("(5)")).toBe(-5);
    expect(toNumber("text")).toBeNull();
  });
});
