import { type Entries, inRoot, isSame } from "../entries/entries.js";
import { type Layout, type Thing, type ThingPlace, type ThingsRule, thingsIn } from "../things/things.js";
import { loopsIn, type Standing, standingIn } from "../things/tree.js";

/** Entries of a root, and what was put back. */
interface Mended {
  entries: Map<string, unknown>;
  back: string[];
}

/** Where a thing goes that stands in what it holds: to where it was before the merge, or out of everything when the merge did not move it. */
const placeBefore = (was: ReadonlyMap<string, Thing>, { thing }: Standing): ThingPlace => {
  const before = was.get(thing.id)?.place;
  return before === undefined || isSame(before, thing.place) ? { order: thing.place.order } : before;
};

const wasMoved = (was: ReadonlyMap<string, Thing>, { thing }: Standing): boolean => !isSame(was.get(thing.id)?.place, thing.place);

/** Opens every ring of things that stand in each other. It ends, for each turn puts back something that the merge moved, or takes something out. */
const opened = (rule: ThingsRule, { was, now }: { was: ReadonlyMap<string, Thing>; now: Mended }): Mended => {
  const [loop] = loopsIn(standingIn({ things: thingsIn(now.entries), kinds: rule.kinds }));
  if (loop === undefined) return now;
  const moved = loop.filter((standing) => wasMoved(was, standing));
  const back = moved.length > 0 ? moved : loop.slice(0, 1);
  for (const standing of back) now.entries.set(`${standing.thing.id}/place`, placeBefore(was, standing));
  return opened(rule, { was, now: { entries: now.entries, back: [...now.back, ...back.map(({ thing }) => thing.id)] } });
};

const noticeOf = ({ back }: Mended): string[] => (back.length === 0 ? [] : [`Two moves put things into each other, so these went back to where they were: ${back.join(", ")}.`]);

/** What a merge left, with no thing in what it holds, and what was mended in words. */
export const mended = ({ things }: Layout, [was, now]: [Entries, Entries]): { entries: Entries; notices: string[] } => {
  const roots = [...things].map(([root, rule]): [string, Mended] => [root, opened(rule, { was: thingsIn(inRoot(was, root)), now: { entries: new Map(inRoot(now, root)), back: [] } })]);
  return { entries: new Map([...now, ...roots.map(([root, { entries }]): [string, Mended["entries"]] => [root, entries])]), notices: roots.flatMap(([, done]) => noticeOf(done)) };
};
