import { describe, expect, it } from "vitest";
import { closest, distance, headingKey, merger, similarGroups, sureKey } from "./similar";

const groups = (values: Record<string, number> | readonly string[]) => similarGroups(new Map(Array.isArray(values) ? values.map((value) => [value, 1]) : Object.entries(values)));
/** What a wash would do without asking: [what is written, what it becomes]. */
const sure = (values: Parameters<typeof groups>[0]) => groups(values).flatMap(({ to, spellings }) => spellings.filter((one) => one.sure && one.value !== to).map(({ value }) => [value, to]));
/** What is only offered. */
const offered = (values: Parameters<typeof groups>[0]) => groups(values).flatMap(({ to, spellings }) => spellings.filter((one) => !one.sure).map(({ value }) => [value, to]));

describe("spellings that surely mean the same", () => {
  it("are told apart by nothing but capitals, spaces, hyphens, commas and the dots of abbreviations", () => {
    expect(new Set(["New York", "new york", "NEW-YORK", " New  York.", "New,York", "new_york", "New\u00a0York"].map(sureKey)).size).toBe(1);
    expect(sureKey("U.S.A.")).toBe(sureKey("usa"));
    expect(sureKey("St. Louis, MO")).toBe(sureKey("st louis mo"));
    expect(sureKey("O’Brien")).toBe(sureKey("o'brien"));
    expect(sureKey("Zu\u0308rich")).toBe(sureKey("zürich"));
    expect(sureKey("东京")).not.toBe(sureKey("北京"));
  });
  it("keep every digit and every sign", () => {
    const different = ["A", "A+", "A-", "C", "C#", "C++", ">5 mg", "<5 mg", "5 mg", "-10 °C", "10 °C", "1 : 2", "2 : 1", "15 l", "1.5 l", "Unit 1-2", "Unit 12", "Size .5", "Size ,5", "Size 5", "+5 V", "-5 V", "50%", "50", "$5 a", "€5 a"];
    expect(new Set(different.map(sureKey)).size).toBe(different.length);
    expect(sure({ A: 5, "A-": 2, "A+": 1, B: 3, "B+": 1, O: 1, "O-": 1 })).toEqual([]);
    expect(offered({ A: 5, "A-": 2, "A+": 1, B: 3, "B+": 1, O: 1, "O-": 1 })).toEqual([]);
    expect(groups(["C developer", "C# developer", "C++ developer", "F# developer"])).toEqual([]);
    expect(groups([">5 mg", "<5 mg", "5 mg", "-10 °C", "10 °C", "1 : 2", "2 : 1", "15 l", "1.5 l", "Unit 1-2", "Unit 12"])).toEqual([]);
  });
  it("keep the order of words that a sign holds apart", () => {
    expect(groups(["Paris - London", "London - Paris", "Paris to London", "London to Paris", "Rome/Oslo", "Oslo/Rome"])).toEqual([]);
    expect(groups(["Baden", "Baden-Baden"])).toEqual([]);
  });
  it("keep capitals where they make something else", () => {
    expect(sure(["10 MW", "10 mW", "5 Mb", "5 MB", "5 M", "5 m", "AA", "Aa", "aa", "dQw4w9", "DQW4W9"])).toEqual([]);
    expect(sure({ "10 am": 6, "10 AM": 1, "10 kg": 5, "10 KG": 1, "10 x 20": 4, "10 X 20": 1 })).toEqual([["10 AM", "10 am"], ["10 KG", "10 kg"], ["10 X 20", "10 x 20"]]);
  });
  it("leave addresses, links and the names of files as they are", () => {
    expect(groups(["a-b@example.org", "a_b@example.org", "ab@example.org", "https://example.org/Ab", "https://example.org/ab"])).toEqual([]);
    expect(sure(["my_file.txt", "my-file.txt", "my file.txt"])).toEqual([]);
  });
});

describe("spellings that somebody has to look at", () => {
  it("are those with other accents, joined words or changed places", () => {
    expect(offered({ Müller: 3, Muller: 2 })).toEqual([["Muller", "Müller"]]);
    expect(offered({ "New York": 3, Newyork: 1 })).toEqual([["Newyork", "New York"]]);
    expect(offered({ "James Henry": 3, "Henry James": 1 })).toEqual([["Henry James", "James Henry"]]);
    expect(offered({ "John Paul Smith": 3, "Smith, John Paul": 1 })).toEqual([["Smith, John Paul", "John Paul Smith"]]);
    expect(offered({ "Smith, John Paul": 3, "John Paul Smith": 1 })).toEqual([["John Paul Smith", "Smith, John Paul"]]);
    expect(offered({ "COVID-19": 4, "Covid 19": 1 })).toEqual([["Covid 19", "COVID-19"]]);
    const pairs: readonly Record<string, number>[] = [{ Müller: 3, Muller: 2 }, { "New York": 3, Newyork: 1 }, { "James Henry": 3, "Henry James": 1 }, { "COVID-19": 4, "Covid 19": 1 }];
    for (const pair of pairs) expect(sure(pair)).toEqual([]);
  });
  it("are words that only look alike", () => {
    expect(groups({ Manchester: 5, manchester: 1, Manchster: 2 })).toMatchObject([{ to: "Manchester", spellings: [{ value: "Manchester", sure: true }, { value: "manchester", sure: true }, { value: "Manchster", sure: false }] }]);
    expect(groups({ Austria: 3, Australia: 3 })).toEqual([]);
    expect(groups({ "Room 1": 3, "Room 2": 3, "Item 10": 1, "Item 11": 1 })).toEqual([]);
    expect(groups({ Anna: 2, Anne: 2, Rome: 1, Nome: 1 })).toEqual([]);
  });
  it("are never opposites, letters or numerals", () => {
    expect(groups({ registered: 9, unregistered: 2, dependent: 9, independent: 1 })).toEqual([]);
    expect(groups({ "Team A": 9, "Team B": 1, "Part II": 9, "Part III": 1 })).toEqual([]);
  });
  it("are not two people who share a name", () => {
    expect(groups({ "Lou Marlowe": 2, "Bo Marlowe": 1, "Pip Thistle": 1, "Kit Thistle": 1, "Tom Smith": 3, "Tim Smith": 2 })).toEqual([]);
    expect(groups({ "Ellis Moss": 2, "Elliss Moss": 1 })).toMatchObject([{ to: "Ellis Moss", spellings: [{ sure: true }, { value: "Elliss Moss", sure: false }] }]);
    expect(groups({ "Anna Anna": 3, "Anna Lena": 1 })).toEqual([]);
  });
  it("may be a rare letter in a short word", () => {
    expect(groups({ "Las Vegas": 12, "Los Vegas": 1 })).toMatchObject([{ to: "Las Vegas", spellings: [{ sure: true }, { value: "Los Vegas", sure: false }] }]);
    expect(groups({ "Las Vegas": 3, "Los Vegas": 2 })).toEqual([]);
    expect(groups({ "New York": 14, "Nwe York": 2 })).toMatchObject([{ to: "New York" }]);
  });
});

describe("the spelling that stays", () => {
  it("is the most frequent one, and then the most careful one", () => {
    expect(groups({ "new york": 1, "New York": 4, "New-York": 1 })).toEqual([{ to: "New York", spellings: [{ value: "New York", count: 4, sure: true }, { value: "new york", count: 1, sure: true }, { value: "New-York", count: 1, sure: true }] }]);
    expect(groups({ "new york": 5, "New York": 2 })).toMatchObject([{ to: "New York" }]);
    expect(groups({ "new york": 1, "New York": 1, "NEW YORK": 1 })).toMatchObject([{ to: "New York" }]);
    expect(groups({ Zurich: 1, Zürich: 1 })).toMatchObject([{ to: "Zürich" }]);
    expect(groups({ " North": 3, north: 1, "North ": 1 })).toMatchObject([{ to: "North" }]);
  });
  it("is always one that somebody wrote", () => {
    // It used to be "Berlin", and then "Nasa" as well.
    expect(groups({ BERLIN: 2, berlin: 1 })).toMatchObject([{ to: "BERLIN" }]);
    expect(groups({ NASA: 2, nasa: 1 })).toMatchObject([{ to: "NASA" }]);
  });
});

it("counts the letters that have to change", () => {
  expect(distance("berlin", "berlin", 2)).toBe(0);
  expect(distance("berlin", "berln", 2)).toBe(1);
  expect(distance("berlin", "brelin", 2)).toBe(1);
  expect(distance("kitten", "sitting", 3)).toBe(3);
  expect(distance("kitten", "sitting", 2)).toBe(3);
});
it("is quick with thousands of different names", () => {
  const names = new Map(Array.from({ length: 4000 }, (_, index) => [`${String.fromCharCode(97 + (index % 26))}${(index * 7919).toString(36)} street${index % 7}`, 1]));
  const start = performance.now();
  similarGroups(names);
  expect(performance.now() - start).toBeLessThan(4000);
});

it("knows headings that mean the same column", () => {
  expect(new Set(["E-mail", "Email", "e_mail", "E-Mail:"].map(headingKey)).size).toBe(1);
  expect(headingKey("FirstName")).toBe(headingKey("first_name"));
  expect(headingKey("Téléphone")).toBe(headingKey("telephone"));
  const different = ["Price €", "Price $", "Price", "Share", "Share %", "2025", "2026", "Name", "Name (2)", "+", "-"];
  expect(new Set(different.map(headingKey)).size).toBe(different.length);
});

describe("the partner in another list", () => {
  const towns = ["Leeds", "York", "São Paulo", "St. Louis", "New York", "Smith, John", "Boston", "Bosten", "Room 1", "Room 2"];
  const near = (...values: string[]) => Object.fromEntries([...closest(values, towns)].map(([value, { to, sure }]) => [value, sure ? `${to}!` : to]));
  it("is the one that is spelled alike", () => {
    expect(near("St Louis", "Sao Paulo", "Leds", "Newyork", "John Smith", "Louis St")).toEqual({ "St Louis": "St. Louis!", "Sao Paulo": "São Paulo", Newyork: "New York", "John Smith": "Smith, John", "Louis St": "St. Louis" });
  });
  it("is left open where two of them come into question, or none", () => {
    expect(near("Bostn", "Room 3", "Hull", "york!", "Edinburgh")).toEqual({ "york!": "York" });
  });
  it("is found in a long list", () => {
    const list = Array.from({ length: 3000 }, (_, index) => `Customer ${String.fromCharCode(65 + (index % 26))}${index}`);
    const start = performance.now();
    expect(closest(["customer A0", "Custmer Q2356"], list).get("Custmer Q2356")).toEqual({ to: "Customer Q2356", sure: false });
    closest(list.map((one) => `${one} x`), list);
    expect(performance.now() - start).toBeLessThan(4000);
  });
});

describe("merging", () => {
  const chosen = [{ to: "New York", from: ["new york", "New-York"] }];
  it("writes the chosen spelling", () => {
    const merge = merger(chosen, false);
    expect(["new york", "New-York", "NEW YORK", "Boston", ""].map(merge)).toEqual(["New York", "New York", "NEW YORK", "Boston", ""]);
  });
  it("also catches next month’s spellings when asked", () => {
    const merge = merger(chosen, true);
    expect(["NEW YORK", "new  york ", "Newyork", "Boston", ""].map(merge)).toEqual(["New York", "New York", "Newyork", "Boston", ""]);
  });
  it("does not take another grade for the same one", () => {
    const merge = merger([{ to: "A", from: ["a"] }, { to: "10 mW", from: ["10  mW"] }], true);
    expect(["a", " A ", "A-", "A+", "10 mW ", "10 MW"].map(merge)).toEqual(["A", "A", "A-", "A+", "10 mW", "10 MW"]);
  });
});
