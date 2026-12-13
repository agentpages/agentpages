import { type Entries, inRoot, isSame } from "../entries/entries.js";
import { type DocumentLayout, type Thing, type ThingPlace, type ThingsRule, thingsIn } from "../things/things.js";
import { loopsIn, type Standing, standingIn } from "../things/tree.js";
import { unseen } from "./unseen.js";

/** Entries of a root, and what was put back. */
interface Mended {
  entries: Map<string, unknown>;
  back: string[];
}

type Things = ReadonlyMap<string, Thing>;

const wasMoved = (was: Things, { id, place }: Thing): boolean => !isSame(was.get(id)?.place, place);

const thingsOf = ([first, ...rest]: readonly [Standing, ...Standing[]]): [Thing, ...Thing[]] => [first.thing, ...rest.map(({ thing }) => thing)];

/** The rings of things that stand in each other. */
const ringsIn = ({ kinds }: ThingsRule, { entries }: Mended): [Thing, ...Thing[]][] =>
  loopsIn(standingIn({ things: thingsIn(entries), kinds })).map(thingsOf);

/** Where a thing goes that stands in what it holds: to where it was before the merge, or out of everything when the merge did not move it. */
const placeBefore = (was: Things, thing: Thing): ThingPlace | undefined => {
  const before = wasMoved(was, thing) ? was.get(thing.id)?.place : undefined;
  return before ?? (thing.place && { order: thing.place.order });
};

/** What goes elsewhere so that a ring opens: what the merge moved, or else the first. */
const movedIn = (ring: readonly [Thing, ...Thing[]], moved: Things): Thing[] => {
  const back = ring.filter(({ id }) => moved.has(id));
  return back.length > 0 ? back : [ring[0]];
};

const putBack = ({ entries, back }: Mended, [was, thing]: [Things, Thing]): void => {
  entries.set(`${thing.id}/place`, placeBefore(was, thing));
  back.push(thing.id);
};

/**
 * Opens every ring of things that stand in each other. What the merge moved into one goes back first. Where that makes
 * others, all that it moved goes back. A ring that is there then was not made by a move, and opens at its first thing.
 */
const opened = (rule: ThingsRule, { was, now }: { was: Things; now: Mended }): Mended => {
  const moved = new Map([...thingsIn(now.entries)].filter(([, thing]) => wasMoved(was, thing)));
  let others: Iterable<[string, Thing]> = [];
  for (let rings = ringsIn(rule, now); rings.length > 0; rings = ringsIn(rule, now)) {
    const back = new Map([...others, ...rings.flatMap((ring) => movedIn(ring, moved)).map((thing): [string, Thing] => [thing.id, thing])]);
    for (const thing of back.values()) {
      moved.delete(thing.id);
      putBack(now, [was, thing]);
    }
    others = moved;
  }
  return now;
};

const noticeOf = ({ back }: Mended): string[] => (back.length === 0 ? [] : [`Two moves put things into each other, so these went back to where they were: ${back.join(", ")}.`]);

/** What a merge left, with no thing in what it holds, and in words what was mended and what shows nowhere. */
export const mended = (layout: DocumentLayout, [was, now]: [Entries, Entries]): { entries: Entries; notices: string[] } => {
  const roots = [...layout.things].map(([root, rule]): [string, Mended] => [root, opened(rule, { was: thingsIn(inRoot(was, root)), now: { entries: new Map(inRoot(now, root)), back: [] } })]);
  return { entries: new Map([...now, ...roots.map(([root, { entries }]): [string, Mended["entries"]] => [root, entries])]), notices: [...roots.flatMap(([, done]) => noticeOf(done)), ...unseen(layout, [was, now])] };
};
