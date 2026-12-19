/** A name that is not taken: the one that is wanted, or with `-2` or the next number after it. */
export const freeName = (wanted: string, isTaken: (name: string) => boolean): string => {
  let name = wanted;
  for (let next = 2; isTaken(name); next += 1) name = numbered(wanted, next);
  return name;
};

const MOST_LETTERS = 64;

const numbered = (name: string, number: number): string => `${name.slice(0, MOST_LETTERS - 1 - String(number).length)}-${String(number)}`;

/** Whether a name is another, or that one with a number after it. */
export const isNumbered = (name: string, wanted: string): boolean => name === wanted || (name.startsWith(`${wanted}-`) && /^\d+$/u.test(name.slice(wanted.length + 1)));
