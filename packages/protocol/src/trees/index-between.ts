import { TREE_INDEX_PATTERN } from "../common/patterns.js";

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const ENDINGS = DIGITS.slice(1);

const RANDOM_CHARACTERS = 4;

/** Where the first siblings go. */
const MIDDLE = "V";

/** How many more siblings an index past the first or last one leaves room for, at least, before indexes get longer. */
const ROOM = DIGITS.length ** 2;

/** Two siblings. Without `after` a gap is before the first one, without `before` after the last. */
interface Bounds {
  after?: string | undefined;
  before?: string | undefined;
}

/** The numbers that the first `width` characters of an index stand for, between those of two siblings. */
interface Gap {
  after: string;
  width: number;
  /** How far apart the two are. */
  size: number;
}

/** The digit of an index at a place. Past its end an index goes on in zeros, which change nothing of its order. */
const digitAt = (index: string, at: number): number => DIGITS.indexOf(index.charAt(at));

/** The gap as few characters wide as makes it larger than `least`. After the last sibling it ends where one more character would begin. */
const gapOver = (least: number, { after = "", before }: Bounds): Gap => {
  let width = 0;
  let size = before === undefined ? 1 : 0;
  while (size <= least) {
    size = size * DIGITS.length + digitAt(before ?? "", width) - digitAt(after, width);
    width += 1;
  }
  return { after, width, size };
};

/** The index of `width` characters that is `step` above the start of a gap. */
const indexAt = ({ after, width }: Gap, step: number): string => {
  const digits: string[] = [];
  let carried = step;
  for (let at = width - 1; at >= 0; at -= 1) {
    const sum = digitAt(after, at) + carried;
    digits.unshift(DIGITS.charAt(sum % DIGITS.length));
    carried = Math.floor(sum / DIGITS.length);
  }
  return digits.join("");
};

/** Past the last sibling the starts count up from it, before the first one they count up to it, and between two they are spread evenly. */
const startsIn = (bounds: Bounds, count: number): ((place: number) => string) => {
  const { after, before } = bounds;
  const isOpen = after === undefined || before === undefined;
  const gap = gapOver(isOpen ? count + ROOM : count, bounds);
  if (before === undefined) return (place) => indexAt(gap, place + 1);
  if (after === undefined) return (place) => indexAt(gap, gap.size - count + place);
  return (place) => indexAt(gap, Math.floor((gap.size * (place + 1)) / (count + 1)));
};

const randomEnding = (random: () => number): string =>
  Array.from({ length: RANDOM_CHARACTERS }, () => ENDINGS.charAt(Math.floor(random() * ENDINGS.length))).join("");

const isIndex = (index: string): boolean => TREE_INDEX_PATTERN.test(index);

const areOrdered = ({ after, before }: Bounds): boolean =>
  [after, before].every((index) => index === undefined || isIndex(index)) &&
  (after === undefined || before === undefined || after < before);

/** What the indexes of `count` siblings start with, in order. */
const startsBetween = (bounds: Bounds, count: number): ((place: number) => string) => {
  if (!areOrdered(bounds)) throw new RangeError("after and before must be indexes, with after < before.");
  const isEmpty = bounds.after === undefined && bounds.before === undefined;
  return startsIn(isEmpty ? { after: MIDDLE } : bounds, count);
};

/**
 * An index that sorts strictly between two siblings, ending in random characters (section 4.2). Without `after` it
 * sorts before `before`, without `before` after `after`. `random` returns a number from 0 to 1, 1 excluded. Throws
 * `RangeError` unless both are indexes and `after < before`.
 */
export const indexBetween = (bounds: { after?: string; before?: string }, random: () => number): string =>
  startsBetween(bounds, 1)(0) + randomEnding(random);

/** The indexes of `count` siblings between the same two, in order, as `indexBetween` makes one. */
export const indexesBetween = (
  bounds: { after?: string | undefined; before?: string | undefined },
  { count, random }: { count: number; random: () => number },
): string[] => {
  const startOf = startsBetween(bounds, count);
  return Array.from({ length: count }, (_, place) => startOf(place) + randomEnding(random));
};
