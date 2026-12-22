import { describe, expect, it } from "vitest";
import { hasLostLetters, mendLetters } from "./letters";

const latin = new TextDecoder("windows-1252");
/** What a program shows that takes UTF-8 for Windows-1252. */
const garble = (text: string): string => latin.decode(new TextEncoder().encode(text));

describe("garbled letters", () => {
  it.each(["García", "Zoë Müller", "naïve café", "Łódź", "“quoted” – dash…", "15 € for 2", "Москва", "東京", "İstanbul", "smörgåsbord", "Nguyễn Văn"])("puts %s back together", (text) => {
    expect(mendLetters(garble(text))).toBe(text);
  });
  it("undoes the mistake when it was made twice", () => {
    expect(mendLetters(garble(garble("García")))).toBe("García");
  });
  it.each(["García", "CAFÉ»", "Île-de-France", "Ångström", "100 °C ± 2", "São Paulo", "ÀÉÎÕÜ", "plain text", "", "Москва", "«É»", "R&D", "AT&T; Inc"])("leaves %s alone", (text) => {
    expect(mendLetters(text)).toBe(text);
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
