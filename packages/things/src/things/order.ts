/** Numbers from 0 to 1, 1 excluded. */
export type RandomNumber = () => number;

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const MIDDLE = 30;

const LAST = DIGITS.length - 1;

const digitAt = (value: number): string => DIGITS.charAt(value);

/** The digit of an order at an index, which is 0 beyond its end. */
const digitOf = (order: string, index: number): number => DIGITS.indexOf(order.charAt(index));

const nonZero = (random: RandomNumber): string => digitAt(1 + Math.floor(random() * 61));

/** Up to two digits within `MOST_ORDER`, the last of them not 0, so that two people who choose a place at once seldom choose the same. */
const withTail = (base: string, random: RandomNumber): string => {
  const room = MOST_ORDER - base.length;
  if (room <= 0) return base;
  return base + (room === 1 ? nonZero(random) : digitAt(Math.floor(random() * 62)) + nonZero(random));
};

/** An order after another, the same up to an index. */
const above = (low: string, { from, random }: { from: number; random: RandomNumber }): string => {
  let index = from;
  while (digitOf(low, index) === LAST) index += 1;
  const next = index < low.length ? digitOf(low, index) + 1 : MIDDLE;
  return withTail(low.slice(0, index) + digitAt(next), random);
};

/** The two orders that another goes between. `""` is before all, and null after all. */
export type Gap = [low: string, high: string | null];

const between = ([low, high]: Gap, random: RandomNumber): string => {
  if (high === null) return above(low, { from: 0, random });
  let index = 0;
  while (digitOf(low, index) === digitOf(high, index)) index += 1;
  const [first, last] = [digitOf(low, index), digitOf(high, index)];
  if (last - first > 1) return withTail(high.slice(0, index) + digitAt(first + Math.floor((last - first) / 2)), random);
  return above(low.padEnd(index + 1, digitAt(0)), { from: index + 1, random });
};

/** So many orders in a gap, from the first to the last, as short as can be. */
export const ordersIn = ([low, high]: Gap, { count, random }: { count: number; random: RandomNumber }): string[] => {
  if (count === 0) return [];
  const [middle, before] = [between([low, high], random), Math.floor(count / 2)];
  return [...ordersIn([low, middle], { count: before, random }), middle, ...ordersIn([middle, high], { count: count - before - 1, random })];
};

/** How long an order may be. */
export const MOST_ORDER = 1024;

export const ORDER_PATTERN: RegExp = new RegExp(`^[0-9A-Za-z]{0,${String(MOST_ORDER - 1)}}[1-9A-Za-z]$`, "u");
