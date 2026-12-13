import { type Entries, inRoot, isSame } from "../entries/entries.js";
import { type DocumentLayout, type Thing, type ThingPlace, type ThingsRule, thingsIn } from "../things/things.js";
import { loopsIn, standingIn } from "../things/tree.js";
import { unseen } from "./unseen.js";

/** Entries of a root, and what was put back. */
interface Mended {
  entries: Map<string, unknown>;
  back: string[];
}

type Things = ReadonlyMap<string, Thing>;

const wasMoved = (was: Things, { id, place }: Thing): boolean => !isSame(was.get(id)?.place, place);

/** Where a thing goes that stands in what it holds: to where it was before the merge, or out of everything when the merge did not move it. */
const placeBefore = (was: Things, thing: Thing): ThingPlace | undefined => {
  const before = wasMoved(was, thing) ? was.get(thing.id)?.place : undefined;
  return before ?? (thing.place && { order: thing.place.order });
};

/** Opens every ring of things that stand in each other. It ends, for each turn puts back something that the merge moved, or takes something out. */
const opened = (rule: ThingsRule, { was, now }: { was: Things; now: Mended }): Mended => {
  const things = thingsIn(now.entries);
  const [loop] = loopsIn(standingIn({ things, kinds: rule.kinds }));
  if (loop === undefined) return now;
  const ring = [...things.values()].filter(({ id }) => loop.includes(id));
  const moved = ring.filter((thing) => wasMoved(was, thing));
  const back = moved.length > 0 ? moved : ring.slice(0, 1);
  for (const thing of back) now.entries.set(`${thing.id}/place`, placeBefore(was, thing));
  return opened(rule, { was, now: { entries: now.entries, back: [...now.back, ...back.map(({ id }) => id)] } });
};

const noticeOf = ({ back }: Mended): string[] => (back.length === 0 ? [] : [`Two moves put things into each other, so these went back to where they were: ${back.join(", ")}.`]);

/** What a merge left, with no thing in what it holds, and in words what was mended and what shows nowhere. */
export const mended = (layout: DocumentLayout, [was, now]: [Entries, Entries]): { entries: Entries; notices: string[] } => {
  const roots = [...layout.things].map(([root, rule]): [string, Mended] => [root, opened(rule, { was: thingsIn(inRoot(was, root)), now: { entries: new Map(inRoot(now, root)), back: [] } })]);
  return { entries: new Map([...now, ...roots.map(([root, { entries }]): [string, Mended["entries"]] => [root, entries])]), notices: [...roots.flatMap(([, done]) => noticeOf(done)), ...unseen(layout, [was, now])] };
};
