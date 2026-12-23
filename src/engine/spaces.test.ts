import { describe, expect, it } from "vitest";
import { breaksOnly, changeCase, trimSpaces } from "./spaces";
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
  it("can take out line breaks and nothing else", () => {
    expect(trimSpaces(" a  b\r\n c\u00a0", breaksOnly)).toBe(" a  b c\u00a0");
    expect(trimSpaces("one line\n", breaksOnly)).toBe("one line");
    expect(trimSpaces("\r\n\r\none\n\ntwo ", breaksOnly)).toBe("one two ");
    expect(trimSpaces(" a  b ", breaksOnly)).toBe(" a  b ");
  });
  it("does not break garbled letters that can still be mended", () => {
    expect(trimSpaces("Garc\u00c3\u00ada", all)).toBe("Garc\u00c3\u00ada");
    expect(trimSpaces("voil\u00c3\u00a0", { repeated: false, breaks: false, invisible: false })).toBe("voil\u00c3\u00a0");
    // Škola
    expect(trimSpaces("\u00c5\u00a0kola", all)).toBe("\u00c5\u00a0kola");
    // In sound text the space is only a space.
    expect(trimSpaces("«\u00a0Café\u00a0»", all)).toBe("« Café »");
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
    ["HENRY VIII TUDOR", "Henry VIII Tudor"],
    ["john smith iii", "John Smith III"],
    ["PAUL VI", "Paul VI"],
    ["nguyễn tường vi", "Nguyễn Tường Vi"],
    ["maxim mix", "Maxim Mix"],
  ])("writes %s as %s", (text, wanted) => {
    expect(changeCase(text, "title", false)).toBe(wanted);
  });
  it("does not touch formulas, links and addresses", () => {
    const formula = '=HYPERLINK("https://example.org/a/Bc","open")';
    for (const mode of ["upper", "lower", "title", "sentence"] as const) expect(changeCase(formula, mode, false)).toBe(formula);
    for (const text of ["https://example.org/a/bc", "www.example.org/a", "ada@example.org", "mailto://ada"]) expect(changeCase(text, "title", true)).toBe(text);
    expect(changeCase("Ada@Example.org", "lower", false)).toBe("ada@example.org");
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
