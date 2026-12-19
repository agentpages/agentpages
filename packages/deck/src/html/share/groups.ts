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
  themed === undefined ? [...entries.values()].flatMap(({ rule }) => (rule === undefined ? [] : (placedName(rule) ?? []))) : [];

const collected = <K>(dressed: readonly Dressed[], keysOf: (one: Dressed) => readonly K[]): Map<K, Dressed[]> => {
  const held = new Map<K, Dressed[]>();
  for (const one of dressed) for (const key of new Set(keysOf(one))) held.set(key, held.get(key) ?? []).get(key)?.push(one);
  return held;
};

const ofClasses = (dressed: readonly Dressed[]): Group[] =>
  Array.from(collected(dressed, (one) => [...(one.node?.classes ?? []), ...placedNames(one)]), ([name, members]) => ({ name, key: `class ${name}`, members }));

const ofKinds = (dressed: readonly Dressed[]): Group[] =>
  Array.from(collected(dressed, ({ themed }) => (themed === undefined ? [] : [themed])), ([kind, members]) => ({ name: TAG_OF_KIND[kind], key: `tag ${TAG_OF_KIND[kind]}`, kind, members }));

/** All that share a class or a tag, in the order of the first rule for each. */
export const groupsOf = (dressed: readonly Dressed[], rules: SharedRules): Group[] =>
  [...ofKinds(dressed), ...ofClasses(dressed)].toSorted((one, other) => rules.orderOf(one.key) - rules.orderOf(other.key));
