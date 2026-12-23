import { unseen } from "./table";

/** What people type into a cell that has nothing in it. Words that can also be an answer are left out: "none", "unknown". */
export const fillerWords: readonly string[] = ["n/a", "#n/a", "n.a.", "null", "(null)", "nil", "nan", "undefined", "-", "--", "---", "–", "—", ".", "..", "...", "?", "??"];

/** Words for `isFiller`. Capitals make no difference in them. */
export const wordSet = (words: readonly string[]): ReadonlySet<string> => new Set(words.flatMap((word) => (word.trim() ? [word.trim(), word.trim().toLowerCase()] : [])));

/** People are called Null, Nan and Nil. Only programs write null and NULL. */
const names = /^(?:Null|Nan|Nil)$/;

/** True for a cell that holds one of the words and nothing else. A name only counts when the list has it just like that. */
export function isFiller(value: string, words: ReadonlySet<string> = usual): boolean {
  if (value === "" || value.length > 40) return false;
  const word = value.replace(unseen, "").trim();
  return words.has(word) || (words.has(word.toLowerCase()) && !names.test(word));
}
const usual = wordSet(fillerWords);
