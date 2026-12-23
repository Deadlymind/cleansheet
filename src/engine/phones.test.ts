import { describe, expect, it } from "vitest";
import { cleanPhone, homeOf, isMarkedPhone, looksLikePhone, phoneDefaults, readCodes, usualPattern } from "./phones";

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
    for (const raw of ["020 7946 0123 / 07700 900123", "555-0101 / 555-0102", "555-0101/555-0102", "555-0101\n555-0102"]) expect(digits()(raw)).toBeNull();
    expect(digits()("030 / 1234567")).toBe("0301234567");
    expect(digits()("02151/123456")).toBe("02151123456");
  });
  it("leaves dates, amounts, cards and accounts alone", () => {
    for (const raw of ["2026-03-04", "04/03/2026", "01.02.2026", "1234567.89", "1,234.50", "1.234.567", "4111 1111 1111 1111", "12345678901234567", "112"]) {
      expect(digits()(raw)).toBeNull();
      expect(world("1")(raw)).toBeNull();
    }
  });
  it("keeps the zero in brackets when no country stands in front of it", () => {
    expect(digits()("(0)30 1234567")).toBe("0301234567");
    expect(digits()("+44 (0)20 7946 0102")).toBe("+442079460102");
  });
});

describe("phone numbers of a country", () => {
  // Worked out by hand from the length of a number in each country.
  it.each([
    ["47", "47 911 22 334", "+4791122334"],
    ["55", "(55) 99123-4567", "+5555991234567"],
    ["55", "55 11 91234-5678", "+5511912345678"],
    ["48", "512 345 110", "+48512345110"],
    ["49", "030 1234510", "+49301234510"],
    ["39", "393 331 2345", "+393933312345"],
    ["39", "39 06 6982 0123", "+390669820123"],
    ["33", "33 1 23 45 67 89", "+33123456789"],
    ["36", "06 30 123 4567", "+36301234567"],
    ["7", "8 (912) 123-45-67", "+79121234567"],
    ["91", "91 98765 43210", "+919876543210"],
    ["44", "7911 123456", "+447911123456"],
    ["225", "07 12 34 56 78", "+2250712345678"],
  ])("+%s: %s is %s", (home, raw, number) => {
    expect(world(home)(raw)).toBe(number);
  });
  it("leaves alone what can be read in two ways or is written like a number from elsewhere", () => {
    // 49 30 1234567 may lack its plus, or the zero of an area code that begins with 4930.
    expect(world("49")("49 30 1234567")).toBeNull();
    expect(world("44")("(212) 555-0110")).toBeNull();
    expect(world("34")("012 345 678")).toBeNull();
    expect(world("54")("15 1234-5678")).toBeNull();
  });
});

describe("phone numbers in a pattern", () => {
  const pattern = (home: string, shape: string) => (raw: string) => cleanPhone(raw, { ...phoneDefaults, style: "pattern", home, pattern: shape });
  it("puts each digit where the pattern has a sign for it", () => {
    expect(["+1 212.555.0119", "2125550119", "1-212-555-0119", "212 555 0119 x5"].map(pattern("1", "(###) ###-####"))).toEqual(["(212) 555-0119", "(212) 555-0119", "(212) 555-0119", "(212) 555-0119 ext 5"]);
    expect(pattern("33", "0# ## ## ## ##")("+33 1 23 45 67 89")).toBe("01 23 45 67 89");
    // The zero may also have a sign of its own.
    expect(pattern("33", "## ## ## ## ##")("+33 1 23 45 67 89")).toBe("01 23 45 67 89");
    expect(pattern("44", "+44 #### ######")("07911 123456")).toBe("+44 7911 123456");
  });
  it("writes numbers from other countries for the whole world, and leaves alone what does not fit", () => {
    expect(pattern("1", "(###) ###-####")("+44 20 7946 0102")).toBe("+442079460102");
    expect(["555-0119", "ask Bob"].map(pattern("1", "(###) ###-####"))).toEqual([null, null]);
    expect(pattern("", "(###) ###-####")("2125550119")).toBeNull();
    for (const code of ["1", "33", "44", "49", "55"]) expect(usualPattern(code)).toMatch(/#/);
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
  it("does not take article numbers and the numbers of books for phone numbers", () => {
    for (const code of ["0010000", "978-3-16-148410-0", "123-45-6789", "12-345-678", "0010-003"]) expect(isMarkedPhone(code)).toBe(false);
    for (const number of ["+49 30 1234567", "(212) 555-0143", "212-555-0143", "1-212-555-0143", "030 1234567", "01 23 45 67 89", "0211/998877"]) expect(isMarkedPhone(number)).toBe(true);
  });
  it("does not take the few numbers from abroad for those at home", () => {
    const home = (values: string[]) => homeOf(values.map((value) => [value, 1]));
    const many = (make: (end: number) => string) => Array.from({ length: 13 }, (_, index) => make(110 + index));
    expect(home([...many((end) => `(212) 555-0${end}`), "+44 20 7946 0958"])).toEqual({ home: "", named: 1, open: 13 });
    expect(home([...many((end) => `030 1234${end}`), "+43 1 2345678"])).toEqual({ home: "", named: 1, open: 13 });
    expect(home([...many((end) => `512 345 ${end}`), "+49 30 1234567"])).toEqual({ home: "", named: 1, open: 13 });
    expect(home([...many((end) => `(664) 634-1${end}`), "+1 212 555 0109"])).toEqual({ home: "", named: 1, open: 13 });
    // One number of the same city is enough.
    expect(home([...many((end) => `030 1234${end}`), "+49 30 123499"])).toEqual({ home: "49", named: 1, open: 13 });
    expect(home([...many((end) => `(212) 555-0${end}`), "1-212-555-0109"])).toEqual({ home: "1", named: 1, open: 13 });
  });
  it("does not guess in a list from all over the world", () => {
    const home = (values: string[]) => homeOf(values.map((value) => [value, 1])).home;
    // 212.555.0119 next to British numbers must not become +44 212….
    expect(home(["+44 20 7946 0123", "+44 20 7946 0124", "+1 212 555 0143", "212.555.0119"])).toBe("");
    expect(home(["+44 20 7946 0123", "+49 30 901820", "030 901821"])).toBe("");
    expect(home(["+1 212 555 0143", "020 7946 0123"])).toBe("");
  });
});
