import type { ThemedKind } from "../../theme/theme.js";
import type { Dressed } from "../build/draft.js";
import { TAG_OF_KIND } from "../write/css.js";
import { placedName, type SharedRules } from "./rules.js";

/** Elements that a class, or their tag, gives a look together. */
export interface Group {
  /** What a style of their look is called. */
  name: string;
  /** The kind, when it is the tag that they share. */
  kind?: ThemedKind;
  /** What the rules for them are found by. */
  key: string;
  members: Dressed[];
}

const placedNames = ({ entries, themed }: Dressed): string[] =>
  [...entries.values()].map(({ rule }) => (themed === undefined && rule !== undefined ? placedName(rule) : undefined)).filter((name) => name !== undefined);

const collected = <K>(dressed: readonly Dressed[], keysOf: (one: Dressed) => readonly K[]): Map<K, Dressed[]> => {
  const held = new Map<K, Dressed[]>();
  for (const [key, one] of dressed.flatMap((given) => [...new Set(keysOf(given))].map((name) => [name, given] as const))) {
    const members = held.get(key);
    if (members === undefined) held.set(key, [one]);
    else members.push(one);
  }
  return held;
};

const ofClasses = (dressed: readonly Dressed[]): Group[] =>
  Array.from(collected(dressed, (one) => [one.node?.classes, placedNames(one)].filter((names) => names !== undefined).flat()), ([name, members]) => ({ name, key: `class ${name}`, members }));

const ofKinds = (dressed: readonly Dressed[]): Group[] =>
  Array.from(collected(dressed, ({ themed }) => [themed].filter((kind) => kind !== undefined)), ([kind, members]) => ({ name: TAG_OF_KIND[kind], key: `tag ${TAG_OF_KIND[kind]}`, kind, members }));

/** All that share a class or a tag, in the order of the first rule for each. */
export const groupsOf = (dressed: readonly Dressed[], rules: SharedRules): Group[] =>
  [...ofKinds(dressed), ...ofClasses(dressed)].toSorted((one, other) => rules.orderOf(one.key) - rules.orderOf(other.key));
