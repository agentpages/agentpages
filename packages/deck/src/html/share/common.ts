import type { Style, StyleName } from "../../properties/styles.js";
import { STYLE_NAMES } from "../look/base.js";
import type { Group } from "./groups.js";
import type { SharedRules } from "./rules.js";

export const isSame = (one: Style, other: Style): boolean => STYLE_NAMES.every((name) => one[name] === other[name]);

const mostCommon = (values: readonly string[]): { value: string; count: number } | undefined => {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const [first] = [...counts].toSorted(([, one], [, other]) => other - one);
  return first && { value: first[0], count: first[1] };
};

/** A property that all of a group have, when what they share gives at least half of them the same value. */
const sharedValue = ({ members, key }: Group, { rules, name }: { rules: SharedRules; name: StyleName }): string | undefined => {
  const entries = members.flatMap((member) => member.entries.get(name) ?? []);
  if (entries.length < members.length) return undefined;
  const given = mostCommon(entries.filter(({ rule }) => rule !== undefined && rules.isFor(rule, key)).map(({ value }) => value));
  return given !== undefined && given.count * 2 >= members.length ? given.value : undefined;
};

/** All that a group shares. */
export const sharedLook = (group: Group, rules: SharedRules): Style => {
  const style: Style = {};
  for (const name of STYLE_NAMES) {
    const value = sharedValue(group, { rules, name });
    if (value !== undefined) style[name] = value;
  }
  return style;
};
