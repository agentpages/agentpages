import type { Style } from "../../properties/styles.js";
import { type Dressed, naturalOf } from "../build/draft.js";
import { layered, STYLE_NAMES } from "../look/base.js";
import { baseIn } from "../look/environment.js";
import type { LookEntry } from "../look/look.js";

/** Whether an element says a value itself, which it then keeps. To stand in the flow is what it does anyway. */
const isSaid = (entry: LookEntry | undefined): boolean => entry?.isOwn === true && entry.value !== "relative";

/** What an element keeps itself: all that its styles, its tag and what it is in do not give it, and all that it said itself. */
export const keptBy = (dressed: Dressed, looks: readonly (Style | undefined)[]): Style => {
  const given = layered(looks);
  const base = baseIn(dressed.tagLook, dressed.around);
  const style: Style = {};
  for (const name of STYLE_NAMES) {
    const natural = base[name] ?? naturalOf(name, dressed.around);
    const value = dressed.entries.get(name)?.value ?? natural;
    if (isSaid(dressed.entries.get(name)) || value !== (given[name] ?? natural)) style[name] = value;
  }
  return style;
};
