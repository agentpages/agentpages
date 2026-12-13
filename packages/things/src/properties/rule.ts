/** What a property may be, and the same in words for whoever wrote something else. */
export interface Rule<T> {
  readonly allowed: string;
  readonly allows: (value: unknown) => value is T;
}

export const oneOf = <const T extends string>(...values: T[]): Rule<T> => ({
  allowed: values.join(", "),
  allows: (value): value is T => values.some((one) => one === value),
});

/** A text that a pattern matches from its start to its end. */
export const written = (pattern: string, allowed: string): Rule<string> => {
  const whole = new RegExp(`^(?:${pattern})$`, "u");
  return { allowed, allows: (value): value is string => typeof value === "string" && whole.test(value) };
};

export const matching = (pattern: RegExp, allowed: string): Rule<string> => ({
  allowed,
  allows: (value): value is string => typeof value === "string" && pattern.test(value),
});

export const FLAG: Rule<boolean> = { allowed: "true, false", allows: (value): value is boolean => typeof value === "boolean" };

/** What is only ever true: without it there is no entry. */
export const ONLY_TRUE: Rule<true> = { allowed: "true", allows: (value): value is true => value === true };

export const wholeFrom = (least: number, most: number): Rule<number> => ({
  allowed: `a whole number from ${String(least)} to ${String(most)}`,
  allows: (value): value is number => Number.isInteger(value) && Number(value) >= least && Number(value) <= most,
});

export const listOf = <T>(each: Rule<T>, most: number): Rule<T[]> => ({
  allowed: `a list of 1 to ${String(most)}, each ${each.allowed}`,
  allows: (value): value is T[] => Array.isArray(value) && value.length > 0 && value.length <= most && value.every(each.allows),
});

const MOST_SHOWN = 80;

/** A value that JSON can hold, without what is deep in it: a client may send any depth. */
const flat = (value: unknown): unknown => {
  if (typeof value === "bigint" || value === undefined) return String(value);
  return typeof value === "object" && value !== null ? "…" : value;
};

const flattened = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(flat);
  if (typeof value !== "object" || value === null) return flat(value);
  return Object.fromEntries(Object.entries(value).map(([key, held]) => [key, flat(held)]));
};

/** A value as a refusal shows it, cut when it is long. */
export const shown = (value: unknown): string => {
  const text = JSON.stringify(flattened(value));
  return text.length <= MOST_SHOWN ? text : `${text.slice(0, MOST_SHOWN)}…`;
};
