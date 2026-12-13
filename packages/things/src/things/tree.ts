import { MOST_DEEP } from "@agentpages/protocol";
import { sortedBy } from "../entries/sorted.js";
import { isPresent, type KindRule, type PlacedThing, type PresentThing, type Thing } from "./things.js";

/** Where a thing reads as standing. */
export interface Standing {
  thing: PresentThing;
  parent: string | null;
  /** What it stands right after for want of a parent, from the outermost in, each in the next. */
  after: readonly PlacedThing[];
}

/** What is where in a root. */
export interface Tree {
  things: ReadonlyMap<string, Thing>;
  standing: ReadonlyMap<string, Standing>;
  /** What stands in a thing, or in none, in order. */
  childrenOf: (parent: string | null) => readonly Standing[];
}

type Kinds = ReadonlyMap<string, KindRule>;

/** What is looked through for where things stand. */
interface Ground {
  things: ReadonlyMap<string, Thing>;
  kinds: Kinds;
}

/** What holds a thing, and what was passed on the way up to that. */
type Way = Pick<Standing, "parent" | "after">;

const NOWHERE: Way = { parent: null, after: [] };

const isPlaced = (thing: Thing | undefined): thing is PlacedThing => thing?.place !== undefined;

/** Goes up to what holds things of a kind, past whatever cannot: a thing that is gone, or holds none of them. */
const wayFrom = ({ things, kinds }: Ground, [start, kind]: [string, string]): Way => {
  const passed = new Set<PlacedThing>();
  for (let id: string | undefined = start; id !== undefined;) {
    const holder = things.get(id);
    if (!isPlaced(holder) || passed.has(holder)) return NOWHERE;
    if (isPresent(holder) && kinds.get(holder.kind)?.holds.has(kind) === true) return { parent: id, after: [...passed].toReversed() };
    if (passed.size === MOST_DEEP) return NOWHERE;
    passed.add(holder);
    id = holder.place.parent;
  }
  return { parent: null, after: [...passed].toReversed() };
};

/** Ways up, each found once for all things of a kind with one parent. */
const waysIn = (ground: Ground): ((thing: PresentThing) => Way) => {
  const found = new Map<string, Way>();
  return ({ id, kind, place: { parent } }) => {
    if (parent === undefined) return NOWHERE;
    const key = `${parent} ${kind}`;
    const way = found.get(key) ?? wayFrom(ground, [parent, kind]);
    found.set(key, way);
    return way.parent === id ? NOWHERE : way;
  };
};

/** What stands where, by its id. */
export type Stands = ReadonlyMap<string | null, Standing>;

/** The standings that stand in each other, each in the next, that the way up from a thing ends in. None when it ends at the top, or at what was passed before. */
const loopAbove = (standing: Stands, [start, passed]: [Standing, Set<string>]): Standing[] => {
  if (passed.has(start.thing.id)) return [];
  const walked: Standing[] = [start];
  passed.add(start.thing.id);
  let at = standing.get(start.parent);
  while (at !== undefined && !passed.has(at.thing.id)) {
    passed.add(at.thing.id);
    walked.push(at);
    at = standing.get(at.parent);
  }
  const cut = walked.findIndex((each) => each === at);
  return cut < 0 ? [] : walked.slice(cut);
};

/** Every ring of things that stand in each other, sorted by their ids. */
export const loopsIn = (standing: ReadonlyMap<string, Standing>): [Standing, ...Standing[]][] => {
  const passed = new Set<string>();
  return [...standing.values()].flatMap((start) => {
    const [first, ...rest] = sortedBy(loopAbove(standing, [start, passed]), ({ thing }) => thing.id);
    return first === undefined ? [] : [[first, ...rest]];
  });
};

/** Where each thing that is there stands, as it is written: some may stand in each other. */
export const standingIn = (ground: Ground): Map<string, Standing> => {
  const wayOf = waysIn(ground);
  return new Map([...ground.things.values()].filter(isPresent).map((thing) => [thing.id, { thing, ...wayOf(thing) }]));
};

const NONE: readonly Standing[] = [];

/** Standings in the order that they have beside each other: by the order and then the id of each, after what each stands right after. */
const inOrder = (standings: readonly Standing[]): Standing[] => {
  const placed = new Set<PlacedThing>(standings.flatMap(({ thing, after }) => [...after, thing]));
  const ranks = new Map(sortedBy([...placed], ({ id, place: { order } }) => `${order} ${id}`).map((thing, rank) => [thing, rank]));
  const rankAt = ({ thing, after }: Standing, level: number): number => Number(ranks.get(after[level] ?? thing));
  return standings.toSorted((one, other) => {
    const shortest = Math.min(one.after.length, other.after.length);
    let level = 0;
    while (level < shortest && one.after[level] === other.after[level]) level += 1;
    return rankAt(one, level) - rankAt(other, level) || one.after.length - other.after.length;
  });
};

const childrenIn = (sorted: readonly Standing[]): Map<string | null, Standing[]> => {
  const children = new Map<string | null, Standing[]>();
  for (const each of sorted) {
    const beside = children.get(each.parent);
    if (beside === undefined) children.set(each.parent, [each]);
    else beside.push(each);
  }
  return children;
};

/** What is where. Of things that stand in each other, which the Store has not mended yet, the first by id stands in none. */
export const treeOf = (ground: Ground): Tree => {
  const standing = standingIn(ground);
  for (const [{ thing }] of loopsIn(standing)) {
    standing.set(thing.id, { thing, ...NOWHERE });
  }
  const children = childrenIn(inOrder([...standing.values()]));
  return { things: ground.things, standing, childrenOf: (parent) => children.get(parent) ?? NONE };
};
