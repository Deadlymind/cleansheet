/**
 * Text that was read with the wrong alphabet: "GarcÃ­a" is "García" saved as UTF-8 and opened as
 * Windows-1252. The mistake keeps every byte, so it can be undone exactly.
 */

/** The characters that Windows-1252 shows for the bytes 0x80 to 0x9F, where they differ from Latin-1. */
const windows: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e,
  "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f,
};
const byteOf = (letter: string): number => windows[letter] ?? letter.charCodeAt(0);

const tail = "[\\u0080-\\u00bf€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]";
/** One letter in two, three or four pieces: the first says how many follow. */
const pieces = new RegExp(`[\\u00c2-\\u00df]${tail}|[\\u00e0-\\u00ef]${tail}{2}|[\\u00f0-\\u00f4]${tail}{3}`, "g");
const likely = /[\u00c2-\u00f4][\u0080-\u00bf\u0152-\u0192\u02c6\u02dc\u2013-\u203a\u20ac\u2122]/;

const decoder = new TextDecoder("utf-8", { fatal: true });
/** Letters nobody types by accident, such as phonetic signs, show that the guess was wrong. */
const plausible = /[\u00a0-\u017f\u0192\u0218-\u021b\u02c6\u02dc\u0370-\u052f\u0590-\u06ff\u0900-\u0dff\u0e00-\u0e7f\u1e00-\u1eff\u2010-\u2044\u20a0-\u20bf\u2100-\u214f\u2190-\u27bf\u3000-\u30ff\u4e00-\u9fff\uac00-\ud7af\uff00-\uffef\ufeff]|[\ud83c-\ud83e]/;

function join(sequence: string): string {
  try {
    const letter = decoder.decode(Uint8Array.from(sequence, byteOf));
    return plausible.test(letter) ? letter : sequence;
  } catch {
    return sequence;
  }
}

function putTogether(text: string): string {
  const found = [...text.matchAll(pieces)];
  // "Ã" and "Â" before a sign are never written on purpose. Other capitals can be: «CAFÉ» ends in É and ».
  const certain = found.some(
    ({ 0: piece, index }) =>
      piece.length > 2 || /^[ÂÃ]|[\u0080-\u009f]/.test(piece) || /\p{Ll}/u.test(text.charAt(index - 1)) || (/[\u00a0-\u00bf]$/.test(piece) && /\p{Ll}/u.test(text.charAt(index + 2))),
  );
  return certain || found.length > 1 ? text.replace(pieces, join) : text;
}

const marks: Record<string, string> = { grave: "\u0300", acute: "\u0301", circ: "\u0302", tilde: "\u0303", uml: "\u0308", ring: "\u030a", cedil: "\u0327" };
const names: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", euro: "€", pound: "£", yen: "¥", cent: "¢", copy: "©", reg: "®", trade: "™", deg: "°", sect: "§", middot: "·",
  bull: "•", hellip: "…", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", szlig: "ß", aelig: "æ", AElig: "Æ", oslash: "ø", Oslash: "Ø",
};

/** "Smith &amp; Sons" is "Smith & Sons", left over from a web page. */
function readEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([A-Za-z]{2,8}));/gi, (whole, decimal?: string, hex?: string, name?: string) => {
    if (name) {
      const accent = /^([A-Za-z])(grave|acute|circ|tilde|uml|ring|cedil)$/.exec(name);
      return names[name] ?? (accent ? (accent[1] + marks[accent[2]]).normalize("NFC") : whole);
    }
    const code = decimal ? Number(decimal) : Number.parseInt(hex ?? "", 16);
    if (code === 160) return " ";
    return code > 31 && code < 0x110000 && !(code >= 0xd800 && code < 0xe000) ? String.fromCodePoint(code) : whole;
  });
}

/** The text as it was meant, or the same text when nothing is wrong with it. */
export function mendLetters(text: string): string {
  let value = text;
  // Files that were saved wrongly twice need two rounds.
  for (let round = 0; round < 3 && likely.test(value); round += 1) {
    const next = putTogether(value);
    if (next === value) break;
    value = next;
  }
  for (let round = 0; round < 2 && value.includes("&"); round += 1) {
    const next = readEntities(value);
    if (next === value) break;
    value = next;
  }
  return value;
}

/** The sign that replaces letters which were lost for good. */
export const hasLostLetters = (text: string): boolean => text.includes("\ufffd");
