/** Numbers from 0 to 1, 1 excluded. */
export type RandomNumber = () => number;

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const MIDDLE = 30;

const digitAt = (value: number): string => DIGITS.charAt(value);

const firstOf = (order: string): number => DIGITS.indexOf(order.charAt(0));

/** Two digits, the last of them not 0, so that two people who choose a place at once seldom choose the same. */
const tail = (random: RandomNumber): string => digitAt(Math.floor(random() * 62)) + digitAt(1 + Math.floor(random() * 61));

const above = (low: string, random: RandomNumber): string => {
  if (low === "") return digitAt(MIDDLE) + tail(random);
  const first = firstOf(low);
  return first === DIGITS.length - 1 ? digitAt(first) + above(low.slice(1), random) : digitAt(first + 1) + tail(random);
};

/** The two orders that another goes between. `""` is before all, and null after all. */
export type Gap = [low: string, high: string | null];

const between = ([low, high]: Gap, random: RandomNumber): string => {
  if (high === null) return above(low, random);
  const [first, last] = [firstOf(low), firstOf(high)];
  if (first === last) return digitAt(first) + between([low.slice(1), high.slice(1)], random);
  return last - first > 1 ? digitAt(first + Math.floor((last - first) / 2)) + tail(random) : digitAt(first) + above(low.slice(1), random);
};

/** So many orders in a gap, from the first to the last, as short as can be. */
export const ordersIn = ([low, high]: Gap, { count, random }: { count: number; random: RandomNumber }): string[] => {
  if (count === 0) return [];
  const [middle, before] = [between([low, high], random), Math.floor(count / 2)];
  return [...ordersIn([low, middle], { count: before, random }), middle, ...ordersIn([middle, high], { count: count - before - 1, random })];
};

export const ORDER_PATTERN: RegExp = /^[0-9A-Za-z]*[1-9A-Za-z]$/u;
