import { type Gap, MOST_ORDER, ordersIn } from "../things/order.js";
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

const orderOf = (standing: Standing | undefined): string | null => (standing === undefined ? null : (standing.after[0] ?? standing.thing).place.order);

/** Refuses a place beside things whose orders leave none that is short enough, and names the one with the longest. */
const refuseFull = (beside: readonly Standing[]): never => {
  const [longest] = beside.map((standing) => ({ id: standing.thing.id, length: String(orderOf(standing)).length })).toSorted((one, other) => other.length - one.length);
  const id = String(longest?.id);
  throw new EditRefused("limit", `There is no place left beside ${id}. Move ${id} elsewhere first, such as to the other end of what it is in, and then do this again.`);
};

/** Writes that things are in one parent or none, in order. */
export const writePlaces = ({ entries }: Plot, { parent, ids, orders }: { parent: string | null; ids: readonly string[]; orders: readonly string[] }): void => {
  ids.forEach((id, index) => {
    entries.set(`${id}/place`, { ...(parent !== null && { parent }), order: orders[index] });
  });
};

/** Puts things in a place, in order. Nothing else is written, but for things after the place that have the order of the one before it: there is no order between the two. */
export const place = (plot: Plot, { tree, things, at }: { tree: Tree; things: readonly Placed[]; at: ThingTarget }): void => {
  const { parent, before, after } = spotAt(tree, { at, going: new Set(things.map(({ id }) => id)) });
  mustHold(plot, [parent === null ? null : standingAt(tree, parent).thing, things.map(({ kind }) => kind)]);
  const [last, low] = [before.at(-1), orderOf(before.at(-1))];
  const twins = after.filter((standing) => orderOf(standing) === low).map(({ thing }) => thing);
  const next = after[twins.length];
  const gap: Gap = [low ?? "", orderOf(next)];
  const going = [...things, ...twins];
  const orders = ordersIn(gap, { count: going.length, random: plot.random });
  if (orders.some((order) => order.length > MOST_ORDER)) refuseFull([last, next].filter((beside) => beside !== undefined));
  writePlaces(plot, { parent, ids: going.map(({ id }) => id), orders });
};

/** Moves things to a place, in the order they are named. */
export const move = (plot: Plot, { ids, at }: OpOf<"move">): void => {
  const tree = treeIn(plot);
  place(plot, { tree, things: [...new Set(ids)].map((id) => standingAt(tree, id).thing), at });
};
