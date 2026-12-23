/**
 * Text that was read with the wrong alphabet: "GarcÃ­a" is "García" saved as UTF-8 and opened as
 * Windows-1252. The mistake keeps every byte, so it can be undone exactly.
 *
 * Sound text can look the same by chance. In "Liberté »" the é, the space that does not break and the » are the
 * three bytes of a Chinese sign. So a cell is only mended when nobody would have typed it like that.
 */

/** The characters that Windows-1252 shows for the bytes 0x80 to 0x9F, where they differ from Latin-1. */
const windows: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e,
  "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f,
};
const byteOf = (letter: string): number => windows[letter] ?? letter.charCodeAt(0);

const tail = "[\\u0080-\\u00bf€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]";
/** One letter in two, three or four pieces: the first says how many follow. */
const sequence = new RegExp(`[\\u00c2-\\u00df]${tail}|[\\u00e0-\\u00ef]${tail}{2}|[\\u00f0-\\u00f4]${tail}{3}`, "g");
const likely = /[\u00c2-\u00f4][\u0080-\u00bf\u0152-\u0192\u02c6\u02dc\u2013-\u203a\u20ac\u2122]/;

const decoder = new TextDecoder("utf-8", { fatal: true });
/** Letters nobody types by accident, such as phonetic signs, show that the guess was wrong. */
const plausible = /[\u00a0-\u017f\u0192\u01a0\u01a1\u01af\u01b0\u0218-\u021b\u02bb\u02bc\u02c6\u02dc\u0300-\u036f\u0370-\u052f\u05d0-\u05ea\u05f3\u05f4\u0600-\u06ff\u0900-\u0dff\u0e00-\u0e7f\u1e00-\u1eff\u2010-\u2044\u20a0-\u20bf\u2100-\u214f\u2190-\u27bf\u3000-\u30ff\u4e00-\u9fff\uac00-\ud7af\uff00-\uffef\ufeff]|[\ud83c-\ud83e]/;

/** The letter that these pieces were, or null when they never were one. */
function letterOf(pieces: string): string | null {
  try {
    const letter = decoder.decode(Uint8Array.from(pieces, byteOf));
    return plausible.test(letter) ? letter : null;
  } catch {
    return null;
  }
}

/** Signs that stand right behind a word. */
const closing = /[’”“‘…»«›‹™®†‡•·–—]/;
const footnote = /[©°²³¹ºª]/;
/** Signs that stand right behind another one, before the next word. */
const opening = /[¿¡„‚€£¥§]/;
const dash = /[–—]/;
const hiddenSpace = "\u00a0";
const softHyphen = "\u00ad";
/** They stand beside accents in Czech, Slovak, Croatian and French. */
const letters = /[šžœŠŽŒŸ]/;

/** Whether somebody may have typed these characters just like that, between the texts `before` and `after`. */
function isTyped(before: string, pieces: string, after: string): boolean {
  if (/[\u0080-\u009f]/.test(pieces) || pieces.length > 3) return false;
  const [lead, one, two] = pieces;
  if (two) {
    // "Liberté »", "blíž…" and "José—¿". A lone â, ã or ç is no word in any language.
    if (!/\p{L}$/u.test(before) && !/[àáèéæåí]/.test(lead)) return false;
    if (one === hiddenSpace) return true;
    const next = [closing, footnote, opening, letters].some((signs) => signs.test(two)) || two === hiddenSpace;
    return next && (closing.test(one) || footnote.test(one) || letters.test(one));
  }
  if (lead === "×") return one === hiddenSpace || closing.test(one) || footnote.test(one);
  // A capital right behind a small letter is no spelling.
  if (lead === "Â" || /\p{Ll}$/u.test(before)) return false;
  if (lead === "Ã") {
    // Portuguese words such as MAÇÃ end in it. Before any other sign, and in front of a word, it is half of a letter.
    if (!/\p{Lu}$/u.test(before)) return false;
    if (one === hiddenSpace || dash.test(one)) return true;
    if (one === softHyphen) return /^\p{Lu}/u.test(after);
    return !/^[\p{L}\p{N}]/u.test(after) && (closing.test(one) || (footnote.test(one) && /\p{Lu}{2}$/u.test(before)));
  }
  if (one === hiddenSpace || one === softHyphen || dash.test(one)) return true;
  if (/[ÄÅ]/.test(lead) && (letters.test(one) || opening.test(one))) return false;
  if (closing.test(one) || /[©²³¹]/.test(one)) return !/^\p{Ll}/u.test(after) || (one === "’" && /^s(?!\p{L})/u.test(after));
  return letters.test(one) || /[¿¡]/.test(one);
}

type Piece = { at: number; end: number; letter: string; sure: boolean };
/** The letters in pieces of a text, and whether it is free of other accents and signs. */
function piecesIn(text: string): { pieces: Piece[]; clean: boolean } {
  const pieces: Piece[] = [];
  let covered = 0;
  for (const { 0: found, index: at } of text.matchAll(sequence)) {
    const letter = letterOf(found);
    if (letter === null) continue;
    const end = at + found.length;
    pieces.push({ at, end, letter, sure: !isTyped(text.slice(0, at), found, text.slice(end)) });
    covered += found.length;
  }
  // Pieces in a row belong to one word. One sure letter vouches for its neighbours, and three in a row are no accident.
  for (let from = 0; from < pieces.length; ) {
    let to = from + 1;
    while (to < pieces.length && pieces[to].at === pieces[to - 1].end) to += 1;
    const row = pieces.slice(from, to);
    if (row.length > 2 || row.some(({ sure }) => sure)) for (const piece of row) piece.sure = true;
    from = to;
  }
  return { pieces, clean: (text.match(/[\u0080-\uffff]/g)?.length ?? 0) === covered };
}

function putTogether(text: string, garbled: boolean): string {
  const { pieces, clean } = piecesIn(text);
  // Next to a sound accent only what is beyond doubt is changed. Without one the whole text was garbled, or none of it.
  const all = clean && pieces.some(({ sure }) => sure);
  const latin = (at: number) => /\p{Script=Latin}/u.test(text.charAt(at - 1));
  const chosen = pieces.filter(({ sure, at, letter }) => sure || all || (garbled && clean && !(letter > "\u2e7f" && latin(at))));
  if (!chosen.length) return text;
  let value = "";
  let from = 0;
  for (const { at, end, letter } of chosen) {
    value += text.slice(from, at) + letter;
    from = end;
  }
  return value + text.slice(from);
}

/** Whether a column was garbled as a whole: some of its letters are beyond doubt, and none of its accents is sound. */
export function isGarbled(values: Iterable<string>): boolean {
  let garbled = false;
  for (const value of values) {
    if (!/[\u0080-\uffff]/.test(value)) continue;
    const { pieces, clean } = piecesIn(value);
    if (!clean) return false;
    garbled ||= pieces.some(({ sure }) => sure);
  }
  return garbled;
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

/** The text as it was meant, or the same text when nothing is wrong with it. `garbled` says that its whole column is. */
export function mendLetters(text: string, garbled = false): string {
  let value = text;
  // Files that were saved wrongly twice need two rounds.
  for (let round = 0; round < 3 && likely.test(value); round += 1) {
    const next = putTogether(value, garbled);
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
