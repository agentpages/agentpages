import type { Style, StyleName } from "../../properties/styles.js";
import type { Dressed } from "../build/draft.js";
import { INITIAL, isInherited, layered, STYLE_NAMES } from "../look/base.js";
import { baseIn } from "../look/environment.js";

/** What a property is where nothing sets it. */
const naturalOf = (name: StyleName, { around }: Dressed): string => (isInherited(name) ? around.inherited[name] : INITIAL[name]);

/** Whether an element says a value itself, which it then keeps. To stand in the flow is what it does anyway. */
const isSaid = (name: StyleName, { entries }: Dressed): boolean => {
  const entry = entries.get(name);
  return entry?.isOwn === true && !(name === "position" && entry.value === "relative");
};

/** What an element keeps itself: all that its styles, its tag and what it is in do not give it, and all that it said itself. */
export const keptBy = (dressed: Dressed, looks: readonly (Style | undefined)[]): Style => {
  const given = layered(looks);
  const base = baseIn(dressed.tagLook, dressed.around);
  const style: Style = {};
  for (const name of STYLE_NAMES) {
    const natural = base[name] ?? naturalOf(name, dressed);
    const value = dressed.entries.get(name)?.value ?? natural;
    if (isSaid(name, dressed) || value !== (given[name] ?? natural)) style[name] = value;
  }
  return style;
};
