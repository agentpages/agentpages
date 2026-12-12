import type { ThemedKind } from "../../theme/theme.js";
import type { Dressed } from "../build/draft.js";
import { plainOf, subjectOf, type Test } from "../css/selector.js";
import type { SheetRule } from "../css/sheet.js";
import { TAG_OF_KIND } from "../write/css.js";

/** Elements that a class, or their tag, gives a look together. */
export interface Group {
  /** What a style of their look is called. */
  name: string;
  /** The kind, when it is the tag that they share. */
  kind?: ThemedKind;
  members: Dressed[];
  /** Whether a rule is for what they share. */
  hasRule: (rule: SheetRule) => boolean;
  /** Whether a rule is for that and nothing more. */
  isPlain: (rule: SheetRule) => boolean;
}

const nameIn = (tests: readonly Test[]): string | undefined => {
  const names = tests.map((test) => (test.is === "class" || test.is === "tag" ? test.name : undefined));
  return names.includes(undefined) ? undefined : names.join("-");
};

/** What a look is called that an element has by where it is: `.stat b` gives it the name `stat-b`. */
const placedName = ({ selector }: SheetRule): string | undefined => {
  const isByTag = subjectOf(selector).every(({ is }) => is === "tag");
  if (selector.compounds.length < 2 || selector.pseudo !== undefined || !isByTag) return undefined;
  const names = selector.compounds.map(({ tests }) => nameIn(tests));
  return names.includes(undefined) ? undefined : names.join("-");
};

const placedNames = ({ entries, themed }: Dressed): string[] =>
  themed === undefined ? [...entries.values()].flatMap(({ rule }) => (rule === undefined ? [] : (placedName(rule) ?? []))) : [];

const hasTest = ({ selector }: SheetRule, wanted: "class" | "tag", name: string): boolean => subjectOf(selector).some((test) => test.is === wanted && test.name === name);

const isPlainRule = ({ selector }: SheetRule, wanted: "class" | "tag", name: string): boolean => {
  const plain = plainOf(selector);
  return plain?.is === wanted && plain.name === name;
};

const collected = <K>(dressed: readonly Dressed[], keysOf: (one: Dressed) => readonly K[]): Map<K, Dressed[]> => {
  const held = new Map<K, Dressed[]>();
  for (const one of dressed) for (const key of new Set(keysOf(one))) held.set(key, held.get(key) ?? []).get(key)?.push(one);
  return held;
};

const ofClasses = (dressed: readonly Dressed[]): Group[] =>
  [...collected(dressed, (one) => [...(one.node?.classes ?? []), ...placedNames(one)])].map(([name, members]) => ({
    name,
    members,
    hasRule: (rule) => hasTest(rule, "class", name) || placedName(rule) === name,
    isPlain: (rule) => isPlainRule(rule, "class", name),
  }));

const ofKinds = (dressed: readonly Dressed[]): Group[] =>
  [...collected(dressed, ({ themed }) => (themed === undefined ? [] : [themed]))].map(([kind, members]) => {
    const name = TAG_OF_KIND[kind];
    return { name, kind, members, hasRule: (rule) => hasTest(rule, "tag", name), isPlain: (rule) => isPlainRule(rule, "tag", name) };
  });

/** All that share a class or a tag, in the order of the first rule for each. */
export const groupsOf = (dressed: readonly Dressed[], rules: readonly SheetRule[]): Group[] => {
  const orderOf = ({ hasRule }: Group): number => (rules.findIndex(hasRule) + rules.length + 1) % (rules.length + 1);
  return [...ofKinds(dressed), ...ofClasses(dressed)]
    .map((group) => ({ group, order: orderOf(group) }))
    .toSorted((one, other) => one.order - other.order)
    .map(({ group }) => group);
};
