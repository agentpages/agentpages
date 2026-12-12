import { isPresent, type KindRule, type Present, type Thing, type ThingPlace } from "./things.js";

/** Where a thing reads as standing: in what, and what it is sorted by there. */
export interface Standing {
  thing: Present;
  parent: string | null;
  /** The order and the id of each thing that it stands right after for want of a parent, and then its own. */
  path: readonly string[];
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
  isPresent(holder) && kinds.get(holder.kind)?.holds.includes(thing.kind) === true;

const ownPath = ({ place, id }: Present): string[] => [place.order, id];

/** Goes from a thing to what it is in, and past whatever cannot hold it: a thing that is gone, or holds nothing. */
const standingOf = (ground: Ground, thing: Present): Standing => {
  const own = ownPath(thing);
  const passed = new Set([thing.id]);
  let place: ThingPlace | undefined = thing.place;
  const above: string[][] = [own];
  while (place?.parent !== undefined) {
    const holder = ground.things.get(place.parent);
    if (holder?.place === undefined || passed.has(holder.id)) return { thing, parent: null, path: own };
    if (isHolderOf(ground, [holder, thing])) return { thing, parent: holder.id, path: above.toReversed().flat() };
    passed.add(holder.id);
    above.push([holder.place.order, holder.id]);
    ({ place } = holder);
  }
  return { thing, parent: null, path: above.toReversed().flat() };
};

type Stands = ReadonlyMap<string, Standing>;

const holderOf = (standing: Stands, { parent }: Standing): Standing | undefined => (parent === null ? undefined : standing.get(parent));

/** The things that stand in each other, each in the next, that the way up from a thing ends in. None when it ends at the top. */
const loopAbove = (standing: Stands, start: Standing): Standing[] => {
  const passed = new Set<Standing>();
  let at: Standing | undefined = start;
  while (at !== undefined && !passed.has(at)) {
    passed.add(at);
    at = holderOf(standing, at);
  }
  const walked = [...passed];
  return at === undefined ? [] : walked.slice(walked.indexOf(at));
};

const idOf = ({ thing: { id } }: Standing): string => id;

const compared = (one: string, other: string): number => (one < other ? -1 : 1);

/** Every ring of things that stand in each other, each sorted by id. */
export const loopsIn = (standing: Stands): Standing[][] => {
  const loops = [...standing.values()].map((start) => loopAbove(standing, start).toSorted((one, other) => compared(idOf(one), idOf(other))));
  return [...new Map(loops.map((loop) => [loop.map(idOf).join(" "), loop])).values()].filter(({ length }) => length > 0);
};

/** Where each thing that is there stands, as it is written: some may stand in each other. */
export const standingIn = (ground: Ground): Map<string, Standing> =>
  new Map([...ground.things.values()].filter(isPresent).map((thing) => [thing.id, standingOf(ground, thing)]));

/** Sorts by the first step of the paths that is not the same. Of two where one begins the other, the shorter one is first. */
const byPath = ({ path: one }: Standing, { path: other }: Standing): number => {
  for (const [at, step] of one.entries()) {
    const against = other[at];
    if (against === undefined) return 1;
    if (against !== step) return compared(step, against);
  }
  return -1;
};

const NONE: readonly Standing[] = [];

const childrenIn = (standing: Stands): Map<string | null, Standing[]> => {
  const children = new Map<string | null, Standing[]>();
  for (const each of [...standing.values()].toSorted(byPath)) {
    const beside = children.get(each.parent);
    if (beside === undefined) children.set(each.parent, [each]);
    else beside.push(each);
  }
  return children;
};

/** What is where. Of things that stand in each other, which the Store has not mended yet, the first by id stands in none. */
export const treeOf = (ground: Ground): Tree => {
  const standing = standingIn(ground);
  for (const [first] of loopsIn(standing)) {
    if (first !== undefined) standing.set(idOf(first), { thing: first.thing, parent: null, path: ownPath(first.thing) });
  }
  const children = childrenIn(standing);
  return { things: ground.things, standing, childrenOf: (parent) => children.get(parent) ?? NONE };
};
