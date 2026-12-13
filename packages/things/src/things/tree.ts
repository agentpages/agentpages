import { sortedBy } from "../entries/sorted.js";
import { isPresent, type KindRule, type Present, type Thing, type ThingPlace } from "./things.js";

/** Where a thing reads as standing: in what, and what it is sorted by there. */
export interface Standing {
  thing: Present;
  parent: string | null;
  /**
   * What it is sorted by there: its order and its id, with a space between, after those of each thing that it stands
   * right after for want of a parent. A space is before every letter that either can have.
   */
  path: string;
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

const isHolderOf = ({ kinds }: Ground, [holder, thing]: [Thing, Present]): boolean =>
  isPresent(holder) && kinds.get(holder.kind)?.holds.has(thing.kind) === true;

const pathOf = ({ order }: ThingPlace, id: string): string => `${order} ${id}`;

/** Goes from a thing to what it is in, and past whatever cannot hold it: a thing that is gone, or holds nothing. */
const standingOf = (ground: Ground, thing: Present): Standing => {
  const own = pathOf(thing.place, thing.id);
  const passed = new Set([thing.id]);
  let [place, path] = [thing.place, own];
  while (place.parent !== undefined) {
    const holder = ground.things.get(place.parent);
    if (holder?.place === undefined || passed.has(holder.id)) return { thing, parent: null, path: own };
    if (isHolderOf(ground, [holder, thing])) return { thing, parent: holder.id, path };
    passed.add(holder.id);
    path = `${pathOf(holder.place, holder.id)} ${path}`;
    ({ place } = holder);
  }
  return { thing, parent: null, path };
};

/** What stands where, by its id. */
export type Stands = ReadonlyMap<string | null, Standing>;

/** The ids of things that stand in each other, each in the next, that the way up from a thing ends in. None when it ends at the top. */
const loopAbove = (standing: Stands, start: Standing): string[] => {
  const passed = new Set<string>();
  let at: Standing | undefined = start;
  while (at !== undefined && !passed.has(at.thing.id)) {
    passed.add(at.thing.id);
    at = standing.get(at.parent);
  }
  const walked = [...passed];
  return at === undefined ? [] : walked.slice(walked.indexOf(at.thing.id));
};

/** Every ring of things that stand in each other, as their ids, sorted. */
export const loopsIn = (standing: Stands): string[][] => {
  const loops = new Set([...standing.values()].map((start) => loopAbove(standing, start).toSorted().join(" ")));
  loops.delete("");
  return [...loops].map((loop) => loop.split(" "));
};

/** Where each thing that is there stands, as it is written: some may stand in each other. */
export const standingIn = (ground: Ground): Map<string, Standing> =>
  new Map([...ground.things.values()].filter(isPresent).map((thing) => [thing.id, standingOf(ground, thing)]));

const NONE: readonly Standing[] = [];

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
  const first = new Set(loopsIn(standing).map(([id]) => id));
  const opened = [...standing.values()].map((each) => (first.has(each.thing.id) ? { thing: each.thing, parent: null, path: pathOf(each.thing.place, each.thing.id) } : each));
  const children = childrenIn(sortedBy(opened, ({ path }) => path));
  return { things: ground.things, standing: new Map(opened.map((each) => [each.thing.id, each])), childrenOf: (parent) => children.get(parent) ?? NONE };
};
