import { describe, expect, it } from "vitest";
import { hasLostLetters, isGarbled, mendLetters } from "./letters";

const latin = new TextDecoder("windows-1252");
/** What a program shows that takes UTF-8 for Windows-1252. */
const garble = (text: string): string => latin.decode(new TextEncoder().encode(text));

describe("garbled letters", () => {
  it.each([
    "García", "Zoë Müller", "naïve café", "Łódź", "“quoted” – dash…", "15 € for 2", "Москва", "東京", "İstanbul", "smörgåsbord", "Nguyễn Văn",
    "Só", "ESPAÑA", "MÜNCHEN", "à la carte", "voilà", "5\u00a0km", "Österreich", "Århus", "В’єтнам", "Trần Hữu Ước", "שלום", "→ ✓ ½", "«\u00a0Liberté\u00a0»",
  ])("puts %s back together", (text) => {
    expect(mendLetters(garble(text))).toBe(text);
  });
  it("undoes the mistake when it was made twice", () => {
    expect(mendLetters(garble(garble("García")))).toBe("García");
  });
  it.each(["García", "CAFÉ»", "Île-de-France", "Ångström", "100 °C ± 2", "São Paulo", "ÀÉÎÕÜ", "plain text", "", "Москва", "«É»", "R&D", "AT&T; Inc"])("leaves %s alone", (text) => {
    expect(mendLetters(text)).toBe(text);
  });
  // Each of these holds the bytes of another letter by chance.
  it.each([
    "«\u00a0Liberté\u00a0»", "«\u00a0Café\u00a0»", "Liberté\u00a0– Égalité", "payé\u00a0€\u00a020", "Å\u00a0være eller ikke", "MALMÖ\u00a0centrum", "HYVÄ\u00a0päivä",
    "“AMANHÃ”", "MAÇÃ\u00a0VERDE", "MANHÃ–TARDE", "„Kříž“", "blíž…”", "Úžasný Úžas", "3 ×\u00a04 ×\u00a05 cm", "A–Ö, Ä–Ü", "José—¿qué?", "hâlâ…”", "HÄ\u00adFEN", "CAFFÈ™",
  ])("leaves the sound text %s alone", (text) => {
    expect(mendLetters(text)).toBe(text);
  });
  it("asks the rest of the column where a word could be sound", () => {
    // Škola, saved as UTF-8 and opened as Windows-1252, or the Norwegian å before a space that does not break
    const open = garble("Škola");
    expect(open).toBe("Å\u00a0kola");
    expect(mendLetters(open)).toBe(open);
    expect(mendLetters(open, true)).toBe("Škola");
    expect(isGarbled([open, "plain"])).toBe(false);
    expect(isGarbled([open, garble("Tomáš")])).toBe(true);
    // A sound accent shows that only some of the cells were garbled.
    expect(isGarbled([open, garble("Tomáš"), "Zoë"])).toBe(false);
  });
  it("mends the garbled half of a cell and leaves the other", () => {
    expect(mendLetters(`« Zoë\u00a0» ${garble("García")}`)).toBe("« Zoë\u00a0» García");
  });
  it("reads what web pages leave behind", () => {
    expect(mendLetters("Smith &amp; Sons")).toBe("Smith & Sons");
    expect(mendLetters("Smith &amp;amp; Sons")).toBe("Smith & Sons");
    expect(mendLetters("Garc&iacute;a, 5&nbsp;km, &#8364;10, &#x41;")).toBe("García, 5 km, €10, A");
    expect(mendLetters("&unknown; &#0; &#xD800;")).toBe("&unknown; &#0; &#xD800;");
  });
  it("tells when letters are lost for good", () => {
    expect(hasLostLetters("Garc\ufffda")).toBe(true);
    expect(hasLostLetters("García")).toBe(false);
  });
});
