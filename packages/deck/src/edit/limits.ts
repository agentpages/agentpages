import { type Entries, inRoot } from "../entries/entries.js";
import { isPresent, type DocumentLayout, thingsIn } from "../things/things.js";
import { type Standing, standingIn } from "../things/tree.js";
import { EditRefused } from "./refusal.js";

/** How many things may stand in each other, each in the next. */
export const MOST_DEEP = 64;

const countIn = (entries: Entries, root: string): number => [...thingsIn(inRoot(entries, root)).values()].filter(isPresent).length;

/** Refuses a change that leaves more things than it found, and more than there may be. */
export const refuseExcess = ({ things }: DocumentLayout, [was, now]: [Entries, Entries]): void => {
  for (const [root, { most }] of things) {
    const count = countIn(now, root);
    if (count > most && count > countIn(was, root)) throw new EditRefused("limit", `${root} would hold ${String(count)} and may hold ${String(most)}: ${String(count - most)} too many.`);
  }
};

/** How many things a thing stands in, as they are written, or more than there may be. */
const depthOf = (standing: ReadonlyMap<string, Standing>, start: Standing): number => {
  let [at, depth]: [Standing | undefined, number] = [start, 0];
  while (at !== undefined && depth <= MOST_DEEP) {
    at = at.parent === null ? undefined : standing.get(at.parent);
    depth += 1;
  }
  return depth;
};

/** Refuses things that stand too deep in others. */
export const refuseDepth = ({ things }: DocumentLayout, entries: Entries): void => {
  for (const [root, { kinds }] of things) {
    const standing = standingIn({ things: thingsIn(inRoot(entries, root)), kinds });
    const deep = [...standing.values()].find((one) => depthOf(standing, one) > MOST_DEEP);
    if (deep !== undefined) throw new EditRefused("limit", `${deep.thing.id} would be more than ${String(MOST_DEEP)} deep in others. Put it in one that is less deep.`);
  }
};
