import { mendLetters } from "./letters";
import { unseen } from "./table";

export type SpaceOptions = {
  /** False leaves the spaces at both ends of a cell. */
  ends?: boolean;
  /** Several spaces in a row become one. */
  repeated: boolean;
  /** Line breaks inside a cell become a space. */
  breaks: boolean;
  /** Take out characters nobody can see, and turn special spaces into ordinary ones. */
  invisible: boolean;
};

const special = /[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g;
/** Most cells have none of this, and then there is nothing to do. */
const suspicious = /^\s|\s$|[^\S ]| {2}|[\u00ad\u180e\u200b\u200e\u200f\u2060-\u2064\ufeff]/;

export function trimSpaces(value: string, { ends = true, repeated, breaks, invisible }: SpaceOptions): string {
  if (!suspicious.test(value)) return value;
  // In "GarcÃ­a" the invisible sign is half of the letter í. Taking it out would make the word impossible to mend.
  if (/[\u00c2-\u00f4][\u00a0\u00ad]/.test(value) && mendLetters(value, true) !== value) return value;
  let text = value;
  if (invisible) text = text.replace(unseen, "").replace(special, " ");
  // Between two words a line break becomes a space. At the ends there is nothing to keep apart.
  if (breaks) text = text.replace(/^\s*[\r\n\u2028\u2029]\s*|\s*[\r\n\u2028\u2029]\s*$/g, "").replace(/\s*[\r\n\u2028\u2029]+\s*/g, " ");
  if (repeated) text = text.replace(/[ \t]{2,}|\t/g, " ");
  return ends ? text.trim() : text;
}
/** What the search for stray spaces takes out. Line breaks are a question of their own. */
export const strayOnly: SpaceOptions = { repeated: true, breaks: false, invisible: true };
export const breaksOnly: SpaceOptions = { ends: false, repeated: false, breaks: true, invisible: false };

/** A letter case for whole cells. */
export type CaseMode = "upper" | "lower" | "title" | "sentence";

/** "o'brien" and "mcdonald" have a second capital in them. */
const second = (word: string): string =>
  word
    .replace(/^([DLO])(['’])(\p{Ll})(?=\p{L}{2})/u, (_, first: string, mark: string, letter: string) => first + mark + letter.toUpperCase())
    .replace(/^Mc(\p{Ll})(?=\p{L}{2})/u, (_, letter: string) => `Mc${letter.toUpperCase()}`);

/** The numbers behind the names of kings and juniors, up to 39. Xi and Vi are names too, unless they stand in capitals. */
const roman = /^(?=..)x{0,3}(?:ix|iv|v?i{0,3})$/;
const isRoman = (word: string, low: string): boolean => roman.test(low) && (word !== low || !/^[vx]i$/.test(low));

export function toTitleCase(text: string): string {
  return text.replace(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’]*/gu, (word, at: number) => {
    const low = word.toLowerCase();
    // A word that starts with a digit keeps its letters: 21st, not 21St.
    if (!/^\p{L}/u.test(low)) return low;
    return at && isRoman(word, low) ? word.toUpperCase() : second(low.charAt(0).toUpperCase() + low.slice(1));
  });
}

export const toSentenceCase = (text: string): string => text.toLowerCase().replace(/^[^\p{L}\p{N}]*\p{L}|[.!?]\s+\p{L}/gu, (start) => start.toUpperCase());

const small = (text: string): boolean => text === text.toLowerCase() && text !== text.toUpperCase();
/** All capitals and longer than an abbreviation: "BERLIN", but not "USA". */
const loud = (text: string): boolean => text === text.toUpperCase() && /\p{Lu}{4}/u.test(text);

/** True for a text written entirely in small letters or entirely in capitals. */
export const isFlat = (text: string): boolean => small(text) || loud(text);

/** A formula stops working when its letters change, and so do links and addresses with capitals in their words. */
const formula = /^\s*=/;
const link = /^\s*(?:\S+:\/\/\S+|www\.\S+|\S+@\S+)\s*$/i;

/** `onlyFlat` leaves alone what somebody wrote with care: McDonald, iPhone, van der Berg. */
export function changeCase(text: string, mode: CaseMode, onlyFlat: boolean): string {
  if ((onlyFlat && !isFlat(text)) || formula.test(text)) return text;
  if ((mode === "title" || mode === "sentence") && link.test(text)) return text;
  if (mode === "upper") return text.toUpperCase();
  if (mode === "lower") return text.toLowerCase();
  return mode === "title" ? toTitleCase(text) : toSentenceCase(text);
}
