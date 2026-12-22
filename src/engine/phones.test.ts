import { describe, expect, it } from "vitest";
import { cleanPhone, homeOf, looksLikePhone, phoneDefaults, readCodes } from "./phones";

const world = (home: string) => (raw: string) => cleanPhone(raw, { ...phoneDefaults, home });
const digits = (options = {}) => (raw: string) => cleanPhone(raw, { ...phoneDefaults, style: "digits", ...options });

describe("phone numbers for the whole world", () => {
  it.each(["(212) 555-0143", "212.555.0143", "1-212-555-0143", "+1 212 555 0143", "2125550143", "001 212 555 0143", "Tel: 212 555 0143"])("writes %s as +12125550143", (raw) => {
    expect(world("1")(raw)).toBe("+12125550143");
  });
  it("knows the zero that is only dialled at home", () => {
    expect(world("44")("020 7946 0123")).toBe("+442079460123");
    expect(world("1")("+44 (0)20 7946 0123")).toBe("+442079460123");
    expect(world("49")("0049 30 901820")).toBe("+4930901820");
    // In Italy the zero belongs to the number.
    expect(world("39")("06 6982 0123")).toBe("+390669820123");
  });
  it("keeps an extension", () => {
    expect(world("1")("(212) 555-0143 x204")).toBe("+12125550143 ext 204");
    expect(cleanPhone("212-555-0143 ext. 7", { ...phoneDefaults, home: "1", dropExtension: true })).toBe("+12125550143");
  });
  it("leaves alone what is not a number of that country", () => {
    for (const raw of ["555-0143", "n/a", "ask Bob", "1-800-FLOWERS", "4.42079E+11", ""]) expect(world("1")(raw)).toBeNull();
    expect(world("")("212 555 0143")).toBeNull();
  });
});

describe("phone numbers as people dial them", () => {
  it("keeps leading zeros and only the digits", () => {
    expect(digits()("(020) 7946-0123")).toBe("02079460123");
    expect(digits()("00042")).toBe("00042");
  });
  it("takes off the codes it is told to", () => {
    const codes = readCodes("1, +44; 0091");
    expect(codes).toEqual(["44", "91", "1"]);
    expect(digits({ codes })("+44 7911 123456")).toBe("7911123456");
    expect(digits({ codes, addZero: true })("0044 7911 123456")).toBe("07911123456");
    expect(digits({ codes })("+33 1 23 45 67 89")).toBe("+33123456789");
    expect(digits({ codes, keepPlus: false })("+33 1 23 45 67 89")).toBe("33123456789");
  });
  it("takes off a bare code only when the rest has the right length", () => {
    const options = { codes: ["1"], bareLength: 10 };
    expect(digits(options)("12125550143")).toBe("2125550143");
    expect(digits(options)("1212555014")).toBe("1212555014");
  });
  it("never runs two numbers together", () => {
    expect(digits()("020 7946 0123 / 07700 900123")).toBeNull();
  });
});

describe("columns of phone numbers", () => {
  it("does not take dates and amounts for numbers", () => {
    expect(["2026-03-04", "04/03/2026", "1234567.89", "12345"].some(looksLikePhone)).toBe(false);
    expect(["(212) 555-0143", "+44 20 7946 0123", "020 7946 0123", "555-0143"].every(looksLikePhone)).toBe(true);
  });
  it("finds out where a column is at home", () => {
    const home = (values: string[]) => homeOf(values.map((value) => [value, 1])).home;
    expect(home(["+1 212 555 0143", "+1 212 555 0144", "(212) 555-0101", "+44 20 7946 0123"])).toBe("1");
    expect(home(["020 7946 0123", "+44 20 7946 0958"])).toBe("44");
    expect(home(["98765 43210", "+91 98765 43211"])).toBe("91");
    expect(home(["(212) 555-0101", "212 555 0102"])).toBe("");
  });
  it("does not guess in a list from all over the world", () => {
    const home = (values: string[]) => homeOf(values.map((value) => [value, 1])).home;
    // 212.555.0119 next to British numbers must not become +44 212….
    expect(home(["+44 20 7946 0123", "+44 20 7946 0124", "+1 212 555 0143", "212.555.0119"])).toBe("");
    expect(home(["+44 20 7946 0123", "+49 30 901820", "030 901821"])).toBe("");
    expect(home(["+1 212 555 0143", "020 7946 0123"])).toBe("");
  });
});
