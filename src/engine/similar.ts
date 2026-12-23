/**
 * Finds different spellings of the same thing, and gives two answers.
 *
 * Sure: only what carries no meaning differs. Capitals, spaces, a hyphen or a comma between two words, the dot of an
 * abbreviation. These may be merged without asking.
 * Close: accents, apostrophes, words joined or swapped, a slip of the pen. Müller and Muller may be one person or
 * two, so somebody has to say so.
 *
 * Digits and signs count in both: A- is not A+, C# is not C, and 1.5 is not 15.
 */
import { isFlat } from "./spaces";
import { unseen } from "./table";

export type Spelling = {
  value: string;
  count: number;
  /** False when somebody has to look before it is merged, as with Bostn and Boston. */
  sure: boolean;
};
export type Group = {
  /** The spelling to use for all of them. */
  to: string;
  spellings: readonly Spelling[];
};

/** Units that a capital turns into others: 10 MW and 10 mW, 5 Mb and 5 MB, 5 M and 5 m. The x in 10 X 20 is none. */
const afterNumber = /(?<=\d ?)(?:(?!x)\p{L}|m(?:w|v|a|hz|j|n|pa|g|l|m|s|b|ev|wh|ah|bit|bps)|[kgtp]b(?:ps)?)(?![\p{L}\p{N}])/giu;
const alone = /(?<![\p{L}\p{N}])(?:[KMGTPkmgtp][Bb]|m(?:W|V|A|Hz|Wh|Ah|J|N|Pa))(?![\p{L}\p{N}])/gu;
/** Codes such as dQw4w9. */
const code = /(?<![\p{L}\p{N}])(?=\p{L}*\p{N})(?=[\p{L}\p{N}]*\p{Ll}[\p{L}\p{N}]*\p{Lu})[\p{L}\p{N}]+/gu;
/** AA, Aa and aa are three different peas. */
const pairs = /^(?:(\p{L})\1)+$/iu;

/** The parts of a text in which a capital makes something else of it. */
const capitals = (text: string): string => (pairs.test(text) ? text : [afterNumber, alone, code].flatMap((place) => text.match(place) ?? []).join(" "));
/** A text in small letters, but only where they mean the same: BERLIN is berlin, while 10 MW and 10 mW stay two things. */
export function smallKey(text: string): string {
  const low = text.toLowerCase();
  const kept = low === text ? "" : capitals(text);
  return kept ? `${low} ^${kept}` : low;
}

/** The same for all spellings that surely mean the same: they differ only in the way somebody types. */
export function sureKey(text: string): string {
  const value = text.normalize("NFC").replace(unseen, "").replace(/\s+/g, " ").trim();
  // In a link even the capitals count, and in an address or the name of a file every sign.
  if (value.includes("://")) return value;
  const low = value.toLowerCase();
  if (/@|^www\.|^\S+\.[\p{Ll}\p{N}]{2,4}$/u.test(low)) return low;
  const kept = value === low ? "" : capitals(value);
  // Most values are plain words, and nothing is to be taken off them.
  const key = /^[\p{L}\p{M} ]*$/u.test(low)
    ? low
    : low
        .replace(/[‘’ʼ´`]/g, "'")
        .replace(/ [‐‑‒–—―] /g, " - ")
        .replace(/(?<=[\p{L}\p{M}])[-_‐‑](?=\p{L})/gu, " ")
        // A comma between two words, but none that belongs to a number: "1,5" and "size ,5" keep theirs.
        .replace(/(?<=[\p{L}\p{M})])[,;]|[,;](?! ?\d)/gu, " ")
        .replace(/(?<!\d)["“”„]|[«»]/g, " ")
        // "St. Louis" and "St Louis", "U.S.A." and "USA". The dot of node.js stays.
        .replace(/(?<=[\p{L}\p{M}])\.(?=[ )]|$)/gu, "")
        .replace(/(?<=(?<![\p{L}\p{M}])\p{L})\.(?=\p{L}(?![\p{L}\p{M}]))/gu, "")
        .replace(/ +/g, " ")
        .trim();
  return kept ? `${key} ^${kept}` : key;
}

const strokes: Record<string, string> = { ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ð: "d", ł: "l", ı: "i", þ: "th" };
/** What is left of a text without its dressing: the words, and the numbers and signs between them. */
type Look = {
  words: readonly string[];
  figures: string;
  /** Everything in its order, without the spaces between words: "newyork", "room5". */
  key: string;
};

function lookAt(text: string): Look | null {
  if (/@|:\/\//.test(text)) return null;
  const plain = text
    .replace(unseen, "")
    .replace(/[‘’ʼ´`]/g, "'")
    .normalize("NFKD")
    .toLowerCase()
    // Only the accents of European scripts. In Hindi and Japanese such marks are letters of their own.
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[ßæœøđðłıþ]/g, (letter) => strokes[letter])
    // Signs between words are a matter of taste. Beside a number they are part of it.
    .replace(/(?<=[\p{L}\p{M}\p{N}])[-_‐](?=\p{L})|(?<=[\p{L}\p{M}])[-_‐](?=\p{N})/gu, " ")
    .replace(/(?<!\p{N})['"]|(?<=[\p{L}\p{M}])\.|\.(?!\p{N})|[!?“”„«»‹›]/gu, "")
    .replace(/(?<=[\p{L}\p{M})])[,;:]|[,;:](?! ?\p{N})/gu, " ")
    .replace(/[([]([^()[\]]*)[)\]]/g, (whole, inner: string) => (/\p{L}/u.test(inner) ? ` ${inner} ` : whole));
  const words: string[] = [];
  const figures: string[] = [];
  let key = "";
  let figure = false;
  for (const part of plain.match(/[\p{L}\p{M}]+|\p{N}+(?:[.,:']\p{N}+)*|[^\s\p{L}\p{M}\p{N}]/gu) ?? []) {
    const word = /^[\p{L}\p{M}]/u.test(part);
    (word ? words : figures).push(part);
    key += word || !figure ? part : ` ${part}`;
    figure = !word;
  }
  return words.length ? { words, figures: figures.join(" "), key } : null;
}

/** The same for headings that mean one column: "E-mail" and "Email", but not "Price €" and "Price $". */
export const headingKey = (name: string): string => lookAt(name)?.key ?? sureKey(name);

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

/** The spellings with one key. */
type Kind = { spellings: Spelling[]; count: number };
/** Kinds that are close to each other, and what is known about them while they are compared with the others. */
type Family = { look: Look; letters: string; mask: number; count: number; kinds: Kind[] };

const roman = /^[ivxlc]+$/;
/**
 * Whether one of the two is likely to be the other with a slip of the pen. Lou Marlowe and Bo Marlowe have
 * most of their letters in common and are two people, so texts of several words are compared word by word.
 */
function isSlip(a: Family, b: Family): boolean {
  const limit = allowed(Math.min(a.letters.length, b.letters.length));
  // Items that only differ in a number or a sign, such as Room 1 and Room 2, are different things.
  if (!limit || a.look.figures !== b.look.figures || bitsIn(a.mask ^ b.mask) > 2 * limit || distance(a.letters, b.letters, limit) > limit) return false;
  // Registered and unregistered: whoever writes more in front means something else.
  if (Math.abs(a.letters.length - b.letters.length) > 1 && (a.letters.endsWith(b.letters) || b.letters.endsWith(a.letters))) return false;
  const [words, others] = [a.look.words, b.look.words];
  if (words.length !== others.length || words.length === 1) return true;
  const left = words.filter((word) => !others.includes(word));
  const right = others.filter((word) => !words.includes(word));
  return (
    left.length === right.length &&
    left.every((word, index) => {
      const other = right[index];
      const own = allowed(Math.min(word.length, other.length));
      if (own) return distance(word, other, own) <= own;
      // Team A and Team B, Part II and Part III.
      if (word.length < 2 || other.length < 2 || (roman.test(word) && roman.test(other))) return false;
      // In a short word one letter makes another word. It counts as a slip when it is rare beside the other.
      return distance(word, other, 1) === 1 && Math.max(a.count, b.count) >= 4 * Math.min(a.count, b.count);
    })
  );
}

/** How much care went into a spelling: capitals where they belong, no stray signs. */
function care(value: string): number {
  let points = 0;
  if (/\p{Lu}/u.test(value)) points += 1;
  if (/^\p{Lu}/u.test(value) && /\p{Ll}/u.test(value)) points += 2;
  if (/[^ -~]/.test(value)) points += 1;
  if (/^[\p{L}\p{N}][\p{L}\p{N}\p{M}\s'’.,&-]*$/u.test(value)) points += 1;
  if (!/[-_]/.test(value)) points += 1;
  return points;
}
/** A spelling and what speaks for it: how often it is written, where one with capitals in the right places counts three times. */
type Vote = { text: string; votes: number };
const better = (a: Vote, b: Vote): number => b.votes - a.votes || care(b.text) - care(a.text) || a.text.localeCompare(b.text);
/**
 * The best spelling of one kind, with the votes of all of them. It is always one that somebody wrote: nobody can
 * know whether "NASA" and "nasa" want to be "Nasa".
 */
function best({ spellings }: Kind): Vote {
  const votes = new Map<string, number>();
  let all = 0;
  for (const { value, count } of spellings) {
    const text = value.replace(unseen, "").replace(/\s+/g, " ").trim();
    const weight = count * (isFlat(text) ? 1 : 3);
    votes.set(text, (votes.get(text) ?? 0) + weight);
    all += weight;
  }
  const [{ text }] = [...votes].map(([one, own]) => ({ text: one, votes: own })).sort(better);
  return { text, votes: all };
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
/** Beyond this many, only what is surely the same is looked for. Nobody could go through the rest. */
const lookLimit = 50_000;

/** One group of all these kinds. The best of the first ones stays, and whatever is not of its kind is a question. */
function groupOf(kinds: readonly Kind[], others: readonly Kind[] = []): Group {
  const [winner] = kinds.map((kind) => ({ kind, vote: best(kind) })).sort((a, b) => better(a.vote, b.vote));
  const spellings = [...kinds, ...others].flatMap((kind) => kind.spellings.map((spelling) => ({ ...spelling, sure: kind === winner.kind })));
  return { to: winner.vote.text, spellings: spellings.sort(byCount) };
}

export function similarGroups(counts: ReadonlyMap<string, number>, close = true): Group[] {
  const kinds = new Map<string, Kind>();
  for (const [value, count] of counts) {
    const key = sureKey(value);
    if (!/[\p{L}\p{N}]/u.test(key)) continue;
    const kind = kinds.get(key);
    if (kind) {
      kind.spellings.push({ value, count, sure: true });
      kind.count += count;
    } else kinds.set(key, { spellings: [{ value, count, sure: true }], count });
  }
  const groups: Group[] = [];
  const all: Family[] = [];
  const byKey = new Map<string, Family>();
  /** Texts of words alone, by their words in the order of the alphabet: "Smith, John" and "John Smith". */
  const byWords = new Map<string, { family: Family; comma: boolean }>();
  for (const kind of kinds.values()) {
    // Two addresses that differ in one letter belong to two people, so they are not looked at any closer.
    const look = kinds.size > lookLimit ? null : lookAt(kind.spellings[0].value);
    if (!look) {
      if (kind.spellings.length > 1) groups.push(groupOf([kind]));
      continue;
    }
    // Two names may have changed places, or a comma says so. With a sign the order counts: Paris - London, London - Paris.
    const sorted = look.figures || look.words.length < 2 ? "" : [...look.words].sort().join(" ");
    const comma = kind.spellings.some(({ value }) => value.includes(","));
    const turned = byWords.get(sorted);
    const known = byKey.get(look.key) ?? (turned && (look.words.length === 2 || comma || turned.comma) ? turned.family : undefined);
    const letters = look.words.join("");
    const family: Family = known ?? { look, letters, mask: lettersIn(letters), count: 0, kinds: [] };
    if (!known) all.push(family);
    family.kinds.push(kind);
    family.count += kind.count;
    byKey.set(look.key, family);
    if (sorted && !turned) byWords.set(sorted, { family, comma });
  }
  const compare = close && all.length <= compareLimit;
  // The more frequent one of two is the one that was meant.
  const open = compare ? all.sort((a, b) => b.count - a.count || (a.look.key < b.look.key ? -1 : 1)) : all;
  const joined = new Uint8Array(open.length);
  for (let i = 0; i < open.length; i += 1) {
    if (joined[i]) continue;
    const { kinds: own } = open[i];
    const slips: Kind[] = [];
    for (let j = i + 1; compare && j < open.length; j += 1) {
      if (joined[j] || !isSlip(open[i], open[j])) continue;
      joined[j] = 1;
      slips.push(...open[j].kinds);
    }
    if (slips.length || own.length > 1 || own[0].spellings.length > 1) groups.push(groupOf(own, slips));
  }
  return groups.sort((a, b) => total(b.spellings) - total(a.spellings) || a.to.localeCompare(b.to));
}
const byCount = (a: Spelling, b: Spelling): number => Number(b.sure) - Number(a.sure) || b.count - a.count || a.value.localeCompare(b.value);
const total = (spellings: readonly Spelling[]): number => spellings.reduce((sum, { count }) => sum + count, 0);

/**
 * For values that another list does not have: the one there that is most likely meant. `sure` says that only the way of
 * typing differs. A value that comes close to two of them gets none, because then the spelling alone cannot tell.
 */
export function closest(values: readonly string[], others: Iterable<string>): Map<string, { to: string; sure: boolean }> {
  type Index = Map<string, string | null>;
  const [typed, looks, turned]: Index[] = [new Map(), new Map(), new Map()];
  const put = (index: Index, key: string, value: string) => {
    if (key) index.set(key, index.has(key) ? null : value);
  };
  const wordsOf = ({ words, figures }: Look) => (figures || words.length < 2 ? "" : [...words].sort().join(" "));
  const familyOf = (look: Look): Family => ({ look, letters: look.words.join(""), mask: lettersIn(look.words.join("")), count: 1, kinds: [] });
  const known: { value: string; family: Family }[] = [];
  for (const value of new Set(others)) {
    const key = sureKey(value);
    if (!key) continue;
    // Berlin and BERLIN over there are one entry, not two.
    const again = typed.has(key);
    put(typed, key, value);
    const look = again ? null : lookAt(value);
    if (!look) continue;
    put(looks, look.key, value);
    put(turned, wordsOf(look), value);
    known.push({ value, family: familyOf(look) });
  }
  const compare = values.length <= compareLimit && known.length <= compareLimit;
  const near = new Map<string, { to: string; sure: boolean }>();
  for (const value of values) {
    const same = typed.get(sureKey(value));
    if (same) near.set(value, { to: same, sure: true });
    const look = same === undefined ? lookAt(value) : null;
    if (!look) continue;
    const plain = looks.get(look.key) ?? turned.get(wordsOf(look));
    if (plain) near.set(value, { to: plain, sure: false });
    if (plain !== undefined || looks.has(look.key) || !compare) continue;
    const own = familyOf(look);
    const hits = known.filter(({ family }) => isSlip(own, family));
    if (hits.length === 1) near.set(value, { to: hits[0].value, sure: false });
  }
  return near;
}

/** Turns the chosen groups into "write this instead of that". `loose` also catches new spellings that surely mean the same. */
export function merger(groups: readonly { to: string; from: readonly string[] }[], loose: boolean): (value: string) => string {
  const exact = new Map<string, string>();
  const keys = new Map<string, string>();
  for (const { to, from } of groups) {
    for (const value of from) if (value !== to) exact.set(value, to);
    if (!loose) continue;
    for (const value of [to, ...from]) {
      const key = sureKey(value);
      if (key && !keys.has(key)) keys.set(key, to);
    }
  }
  const known = new Map<string, string>();
  return (value) => {
    const direct = exact.get(value);
    if (direct !== undefined || !loose || value === "") return direct ?? value;
    let next = known.get(value);
    if (next === undefined) {
      next = keys.get(sureKey(value)) ?? value;
      known.set(value, next);
    }
    return next;
  };
}
