import { describe, expect, it } from "vitest";
import { changeCase, trimSpaces } from "./spaces";
import { isBlank } from "./table";

const all = { repeated: true, breaks: true, invisible: true };

describe("spaces", () => {
  it("takes out what nobody sees", () => {
    expect(trimSpaces("  Ada   Lovelace ", all)).toBe("Ada Lovelace");
    expect(trimSpaces("\u00a0Ada\u2009\u200bLovelace\ufeff", all)).toBe("Ada Lovelace");
    expect(trimSpaces("one\r\n  two\nthree", all)).toBe("one two three");
    expect(trimSpaces("one\ttwo", all)).toBe("one two");
  });
  it("does only what is switched on", () => {
    expect(trimSpaces(" a  b ", { ...all, repeated: false })).toBe("a  b");
    expect(trimSpaces("a\nb", { ...all, breaks: false })).toBe("a\nb");
    expect(trimSpaces("a\u200bb", { ...all, invisible: false })).toBe("a\u200bb");
  });
  it("does not break garbled letters that can still be mended", () => {
    expect(trimSpaces("Garc\u00c3\u00ada", all)).toBe("Garc\u00c3\u00ada");
    expect(trimSpaces("voil\u00c3\u00a0", { repeated: false, breaks: false, invisible: false })).toBe("voil\u00c3\u00a0");
  });
  it("keeps the joiners that hold emoji and Persian words together", () => {
    expect(trimSpaces("👩‍🚀", all)).toBe("👩‍🚀");
    expect(trimSpaces("می‌خواهم", all)).toBe("می‌خواهم");
  });
  it("knows a cell that only looks empty", () => {
    expect(["", " ", "\u00a0", "\u200b\t\n", "\ufeff"].every(isBlank)).toBe(true);
    expect(["0", "-", ".", "é"].some(isBlank)).toBe(false);
  });
});

describe("letter case", () => {
  it.each([
    ["ada lovelace", "Ada Lovelace"],
    ["O'BRIEN", "O'Brien"],
    ["jean-luc d'arc", "Jean-Luc D'Arc"],
    ["it's a dog's life", "It's A Dog's Life"],
    ["mcdonald", "McDonald"],
    ["21st street", "21st Street"],
    ["élodie ünal", "Élodie Ünal"],
  ])("writes %s as %s", (text, wanted) => {
    expect(changeCase(text, "title", false)).toBe(wanted);
  });
  it("starts every sentence with a capital", () => {
    expect(changeCase("HELLO THERE. how are you? fine", "sentence", false)).toBe("Hello there. How are you? Fine");
  });
  it("can leave careful spellings alone", () => {
    expect(changeCase("van der Berg", "title", true)).toBe("van der Berg");
    expect(changeCase("USA", "title", true)).toBe("USA");
    expect(changeCase("berlin", "title", true)).toBe("Berlin");
    expect(changeCase("BERLIN", "title", true)).toBe("Berlin");
  });
});
