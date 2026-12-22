/**
 * Finds different spellings of the same thing. Two ways, as OpenRefine does it:
 * a key that ignores what does not matter (capitals, accents, punctuation, the order of words),
 * and the number of letters that would have to change.
 */
import { isFlat, toTitleCase } from "./spaces";

export type Spelling = {
  value: string;
  count: number;
  /** False when only the letters are close, as in Bostn and Boston: worth a look before merging. */
  sure: boolean;
};
export type Group = {
  /** The spelling to use for all of them. */
  to: string;
  spellings: readonly Spelling[];
};

const strokes: Record<string, string> = { ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ð: "d", ł: "l", ı: "i", þ: "th" };

/** The same for all spellings that differ in capitals, accents, punctuation, spaces and the order of words. */
export function keyOf(text: string): string {
  const words = text
    .toLowerCase()
    .normalize("NFKD")
    // Only the accents of European scripts. In Hindi and Japanese such marks are letters of their own.
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[ßæœøđðłıþ]/g, (letter) => strokes[letter])
    .replace(/['’.]/g, "")
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter(Boolean);
  return [...new Set(words)].sort().join(" ");
}

/**
 * How many letters have to be added, dropped, changed or swapped with their neighbour, or
 * `limit + 1` when it is more than `limit`.
 */
export function distance(a: string, b: string, limit: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let older: number[] = [];
  let above = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j += 1) {
      let cost = Math.min(above[j] + 1, row[j - 1] + 1, above[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, older[j - 2] + 1);
      row.push(cost);
      if (cost < least) least = cost;
    }
    if (least > limit) return limit + 1;
    older = above;
    above = row;
  }
  return above[b.length];
}

/** Longer words may differ in more letters. Short ones are too often really different. */
const allowed = (length: number): number => (length < 5 ? 0 : length < 9 ? 1 : 2);

/** What is known about the spellings with one key while they are compared with the others. */
type Entry = { words: readonly string[]; letters: string; digits: string; mask: number; count: number; spellings: Spelling[] };

/**
 * Whether one of the two is likely to be the other with a slip of the pen. Lou Marlowe and Bo Marlowe have
 * most of their letters in common and are two people, so texts of several words are compared word by word.
 */
function isSlip(a: Entry, b: Entry): boolean {
  const limit = allowed(Math.min(a.letters.length, b.letters.length));
  // Items that only differ in a number, such as Room 1 and Room 2, are different things.
  if (!limit || a.digits !== b.digits || bitsIn(a.mask ^ b.mask) > 2 * limit || distance(a.letters, b.letters, limit) > limit) return false;
  if (a.words.length !== b.words.length || a.words.length === 1) return true;
  const others = b.words.filter((word) => !a.words.includes(word));
  return a.words
    .filter((word) => !b.words.includes(word))
    .every((word, index) => {
      const other = others[index];
      const own = allowed(Math.min(word.length, other.length));
      if (own) return distance(word, other, own) <= own;
      // In a short word one letter makes another word. It counts as a slip when it is rare beside the other.
      return distance(word, other, 1) === 1 && Math.max(a.count, b.count) >= 4 * Math.min(a.count, b.count);
    });
}

/** How much care went into a spelling: capitals where they belong, no stray signs. */
function care(value: string): number {
  let points = 0;
  if (value === value.trim() && !/\s{2}/.test(value)) points += 2;
  if (/^\p{Lu}/u.test(value) && /\p{Ll}/u.test(value)) points += 2;
  if (/[^ -~]/.test(value)) points += 1;
  if (/^[\p{L}\p{N}][\p{L}\p{N}\p{M}\s'’.&-]*$/u.test(value)) points += 1;
  if (!/[-_]/.test(value)) points += 1;
  return points;
}
/** The most frequent spelling, where one with capitals in the right places counts three times. */
function best(spellings: readonly Spelling[]): string {
  const votes = new Map<string, number>();
  for (const { value, count, sure } of spellings) {
    const text = value.trim().replace(/\s+/g, " ");
    if (sure) votes.set(text, (votes.get(text) ?? 0) + count * (isFlat(text) ? 1 : 3));
  }
  const winner = [...votes].sort(([a, x], [b, y]) => y - x || care(b) - care(a) || a.localeCompare(b))[0][0];
  // Between "BERLIN" and "berlin" neither is right.
  return votes.size > 1 && [...votes.keys()].every(isFlat) && [...votes.keys()].some((text) => text === text.toUpperCase()) ? toTitleCase(winner) : winner;
}

/** Which letters a word has, as bits. Words that are close share almost all of them. */
function lettersIn(text: string): number {
  let mask = 0;
  for (let index = 0; index < text.length; index += 1) mask |= 1 << (text.charCodeAt(index) & 31);
  return mask;
}
function bitsIn(mask: number): number {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count += 1;
  return count;
}

/** Pairs of texts are only compared up to this many different values. */
export const compareLimit = 4000;

export function similarGroups(counts: ReadonlyMap<string, number>, close = true): Group[] {
  const byKey = new Map<string, Spelling[]>();
  for (const [value, count] of counts) {
    const key = keyOf(value);
    if (!key) continue;
    const group = byKey.get(key);
    if (group) group.push({ value, count, sure: true });
    else byKey.set(key, [{ value, count, sure: true }]);
  }
  const groups: Group[] = [];
  const open: (Entry & { key: string })[] = [];
  for (const [key, spellings] of byKey) {
    const letters = key.replace(/ /g, "");
    // Two addresses that differ in one letter belong to two people.
    if (close && /\p{L}{3}/u.test(key) && !/@|:\/\//.test(spellings[0].value)) open.push({ key, words: key.split(" "), letters, digits: key.replace(/\D/g, ""), mask: lettersIn(letters), count: total(spellings), spellings });
    else if (spellings.length > 1) groups.push({ to: best(spellings), spellings: spellings.sort(byCount) });
  }
  open.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  const joined = new Uint8Array(open.length);
  for (let i = 0; i < open.length; i += 1) {
    if (joined[i]) continue;
    const members = [...open[i].spellings];
    if (open.length <= compareLimit) {
      for (let j = i + 1; j < open.length; j += 1) {
        if (joined[j]) continue;
        const { letters, spellings } = open[j];
        // "New York" and "Newyork" have the same letters. That is as sure as the same key.
        const same = open[i].letters === letters;
        if (!same && !isSlip(open[i], open[j])) continue;
        joined[j] = 1;
        members.push(...(same ? spellings : spellings.map((spelling) => ({ ...spelling, sure: false }))));
      }
    }
    if (members.length > 1) groups.push({ to: best(members), spellings: members.sort(byCount) });
  }
  return groups.sort((a, b) => total(b.spellings) - total(a.spellings) || a.to.localeCompare(b.to));
}
const byCount = (a: Spelling, b: Spelling): number => Number(b.sure) - Number(a.sure) || b.count - a.count || a.value.localeCompare(b.value);
const total = (spellings: readonly Spelling[]): number => spellings.reduce((sum, { count }) => sum + count, 0);

/** Turns the chosen groups into "write this instead of that". `loose` also catches new spellings with the same key. */
export function merger(groups: readonly { to: string; from: readonly string[] }[], loose: boolean): (value: string) => string {
  const exact = new Map<string, string>();
  const keys = new Map<string, string>();
  for (const { to, from } of groups) {
    for (const value of from) if (value !== to) exact.set(value, to);
    if (!loose) continue;
    for (const value of [to, ...from]) {
      const key = keyOf(value);
      if (key && !keys.has(key)) keys.set(key, to);
    }
  }
  const known = new Map<string, string>();
  return (value) => {
    const direct = exact.get(value);
    if (direct !== undefined || !loose || value === "") return direct ?? value;
    let next = known.get(value);
    if (next === undefined) {
      next = keys.get(keyOf(value)) ?? value;
      known.set(value, next);
    }
    return next;
  };
}
