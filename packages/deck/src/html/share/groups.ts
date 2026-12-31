import { STYLE_CLASS, THEMED_KINDS, type ThemedKind } from "../../theme/theme.js";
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

const placedNames = ({ entries, themed }: Dressed): (string | undefined)[] =>
  [...entries.values()].map(({ rule }) => (themed === undefined && rule !== undefined ? placedName(rule) : undefined));

const isStyleName = (name: string | undefined): name is string => STYLE_CLASS.allows(name);

/** The names of the styles that something may have. */
const namesOf = (dressed: Dressed): Set<string> => new Set([...new Set(dressed.node?.classes), ...placedNames(dressed)].filter(isStyleName));

const ofClasses = (dressed: readonly Dressed[]): Group[] => {
  const held = new Map<string, Dressed[]>();
  for (const [name, one] of dressed.flatMap((given) => Array.from(namesOf(given), (key) => [key, given] as const))) {
    const members = held.get(name);
    if (members === undefined) held.set(name, [one]);
    else members.push(one);
  }
  return Array.from(held, ([name, members]) => ({ name, key: `class ${name}`, members }));
};

const ofKinds = (dressed: readonly Dressed[]): Group[] =>
  THEMED_KINDS.map((kind) => ({ name: TAG_OF_KIND[kind], key: `tag ${TAG_OF_KIND[kind]}`, kind, members: dressed.filter(({ themed }) => themed === kind) })).filter(({ members }) => members.length > 0);

/** All that share a class or a tag, in the order of the first rule for each. */
export const groupsOf = (dressed: readonly Dressed[], rules: SharedRules): Group[] =>
  [...ofKinds(dressed), ...ofClasses(dressed)].toSorted((one, other) => rules.orderOf(one.key) - rules.orderOf(other.key));
