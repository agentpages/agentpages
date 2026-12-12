const MOST_SHOWN = 60;
const MOST_NAMED = 20;
const MOST_ALIKE = 3;

const cut = (text: string): string => `${Array.from(text).slice(0, MOST_SHOWN).join("")}…`;

/** Some text as a message repeats it: its start, when it is long. */
export const quoted = (text: string): string => JSON.stringify(text.length > MOST_SHOWN ? cut(text) : text);

const quotedWhole = (text: string): string => (text.length > MOST_SHOWN ? `${quoted(text)}, which has ${Array.from(text).length} characters` : quoted(text));

/** Every name, or the first of very many. */
export const listed = (names: readonly string[]): string =>
  names.length > MOST_NAMED ? `${names.slice(0, MOST_NAMED).join(", ")} and ${names.length - MOST_NAMED} more` : names.join(", ");

const named = (key: PropertyKey): string => (String(key).length > MOST_SHOWN ? cut(String(key)) : String(key));

const objectWith = (keys: readonly string[]): string => (keys.length === 0 ? "an empty object" : `an object with ${listed(keys.map(named))}`);

/** A value as a message names what it received: its kind, and no more of it than its start. */
export const received = (value: unknown): string => {
  if (typeof value === "string") return `the text ${quotedWhole(value)}`;
  if (Array.isArray(value)) return value.length === 0 ? "an empty list" : "a list";
  return typeof value === "object" && value !== null ? objectWith(Object.keys(value)) : String(value);
};

const isPosition = (key: PropertyKey): key is number => typeof key === "number";

/** Where a field is, such as `ops[0].target.find`. */
export const pathText = (path: readonly PropertyKey[]): string =>
  path.map((key, at) => (isPosition(key) ? `[${key}]` : `${at === 0 ? "" : "."}${named(key)}`)).join("");

/** The last of several after `or`. */
export const either = (names: readonly string[]): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.slice(-1).join("")}`;

const plain = (name: string): string => name.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, "");

/** A row of the table of [Wagner and Fischer](https://doi.org/10.1145/321796.321811), from the one above it. */
const nextRow = (above: readonly number[], { letter, other }: { letter: string; other: string }): number[] => {
  const row: number[] = [];
  for (const [at, up] of above.entries()) {
    const corner = above[at - 1] ?? Infinity;
    row.push(Math.min(up + 1, (row[at - 1] ?? Infinity) + 1, corner + Number(letter !== other[at - 1])));
  }
  return row;
};

/** How many letters to add, drop or change to make one text of another. */
const slipsBetween = (one: string, other: string): number =>
  Array.from(one).reduce((above, letter) => nextRow(above, { letter, other }), Array.from({ length: other.length + 1 }, (_, at) => at)).slice(-1)
    .reduce((sum, last) => sum + last, 0);

const hasSameLetters = (one: string, other: string): boolean => one.length === other.length && Array.from(one).every((letter) => one.split(letter).length === other.split(letter).length);

/** Letters in another order are one slip. */
const slipsFrom = (one: string, other: string): number => (one !== other && hasSameLetters(one, other) ? 1 : slipsBetween(one, other));

const LETTERS_PER_SLIP = 3;

/** How many slips may make one name of another: none is so far that it keeps nothing of it. */
const mostSlips = (one: string, other: string): number => Math.ceil(Math.min(one.length, other.length) / LETTERS_PER_SLIP);

/** The names most like `wanted`. None when none is. */
export const alike = (names: readonly string[], wanted: string): string[] => {
  const measured = names.map((name) => ({ name, slips: slipsFrom(plain(name), plain(wanted)) }));
  const near = measured.filter(({ name, slips }) => slips <= mostSlips(plain(name), plain(wanted)) && slips < plain(wanted).length);
  const least = Math.min(...near.map(({ slips }) => slips));
  return near
    .filter(({ slips }) => slips === least)
    .slice(0, MOST_ALIKE)
    .map(({ name }) => name);
};

/** What there is in place of a name that is not there: those like it, or else all. */
export const insteadOf = (wanted: string, names: readonly string[]): string => {
  const near = alike(names, wanted);
  if (near.length > 0) return `Did you mean ${either(near)}?`;
  return names.length === 0 ? "There are none." : `There are: ${listed(names)}.`;
};
