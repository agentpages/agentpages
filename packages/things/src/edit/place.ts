import { type Gap, ordersIn } from "../things/order.js";
import type { Standing, Tree } from "../things/tree.js";
import { mustHold, type Plot, standingAt, treeIn } from "./ground.js";
import type { OpOf, ThingTarget } from "./ops.js";
import { EditRefused } from "./refusal.js";

/** A thing that goes somewhere. */
interface Placed {
  id: string;
  kind: string;
}

/** What things go in, and between which others. */
interface Spot {
  parent: string | null;
  before: readonly Standing[];
  after: readonly Standing[];
}

/** Refuses a place in or beside one of the things that go there. */
const mustBeApart = (tree: Tree, [id, going]: [string | null, ReadonlySet<string>]): void => {
  for (let at = id; at !== null; at = standingAt(tree, at).parent) {
    if (going.has(at)) throw new EditRefused("parent_cycle", `${at} cannot go beside itself or into what it holds. Name a place outside it.`);
  }
};

/** The thing that a target names, if it names one. */
const named = (at: ThingTarget): string | null => ("of" in at ? at.of : at.in) ?? null;

const spotAt = (tree: Tree, { at, going }: { at: ThingTarget; going: ReadonlySet<string> }): Spot => {
  mustBeApart(tree, [named(at), going]);
  const parent = "of" in at ? standingAt(tree, at.of).parent : named(at);
  const others = tree.childrenOf(parent).filter(({ thing }) => !going.has(thing.id));
  const beside = "of" in at ? others.findIndex(({ thing }) => thing.id === at.of) : 0;
  const cut = { before: beside, after: beside + 1, start: 0, end: others.length }[at.side];
  return { parent, before: others.slice(0, cut), after: others.slice(cut) };
};

const orderOf = (standing: Standing | undefined): string | null => standing?.path.split(" ")[0] ?? null;

/** Writes that things are in one parent or none, in order, in a gap between two orders. */
export const writePlaces = ({ entries, random }: Plot, { parent, ids, gap }: { parent: string | null; ids: readonly string[]; gap: Gap }): void => {
  const orders = ordersIn(gap, { count: ids.length, random });
  ids.forEach((id, index) => {
    entries.set(`${id}/place`, { ...(parent !== null && { parent }), order: orders[index] });
  });
};

/** Puts things in a place, in order. Nothing else is written, but for things after the place that have the order of the one before it: there is no order between the two. */
export const place = (plot: Plot, { tree, things, at }: { tree: Tree; things: readonly Placed[]; at: ThingTarget }): void => {
  const { parent, before, after } = spotAt(tree, { at, going: new Set(things.map(({ id }) => id)) });
  mustHold(plot, [parent === null ? null : standingAt(tree, parent).thing, things.map(({ kind }) => kind)]);
  const low = orderOf(before.at(-1));
  const twins = after.filter((standing) => orderOf(standing) === low).map(({ thing }) => thing);
  const going = [...things, ...twins];
  writePlaces(plot, { parent, ids: going.map(({ id }) => id), gap: [low ?? "", orderOf(after[twins.length])] });
};

/** Moves things to a place, in the order they are named. */
export const move = (plot: Plot, { ids, at }: OpOf<"move">): void => {
  const tree = treeIn(plot);
  place(plot, { tree, things: [...new Set(ids)].map((id) => standingAt(tree, id).thing), at });
};
