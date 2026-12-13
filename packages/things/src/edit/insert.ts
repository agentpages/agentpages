import { ordersIn, type RandomNumber } from "../things/order.js";
import { ID, thingsIn } from "../things/things.js";
import { assign } from "./assign.js";
import { kindRule, mustHold, type Plot, treeIn } from "./ground.js";
import type { NewThing, OpOf } from "./ops.js";
import { place, writePlaces } from "./place.js";
import { EditRefused } from "./refusal.js";

const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const CHARACTERS = `${LETTERS}23456789`;

/** An id of five characters that is not among those taken. */
export const freeId = (taken: ReadonlySet<string>, random: RandomNumber): string => {
  const id = [LETTERS, CHARACTERS, CHARACTERS, CHARACTERS, CHARACTERS].map((from) => from.charAt(Math.floor(random() * from.length))).join("");
  return taken.has(id) ? freeId(taken, random) : id;
};

const mustBeFree = (taken: ReadonlySet<string>, id: string): string => {
  if (!ID.allows(id)) throw new EditRefused("op_form", `${JSON.stringify(id)} is no id: an id is ${ID.allowed}.`);
  if (taken.has(id)) throw new EditRefused("id_taken", `${id} is the id of something that is or was there. Choose another, or leave it out to get a free one.`);
  return id;
};

/** Makes a thing with all that it holds, and no place yet. `taken` are the ids there are. */
const make = (plot: Plot, [{ id: chosen, kind, set = {}, holds = [] }, taken]: [NewThing, Set<string>]): string => {
  const { fault } = kindRule(plot, kind);
  const id = chosen === undefined ? freeId(taken, plot.random) : mustBeFree(taken, chosen);
  taken.add(id);
  plot.entries.set(`${id}/kind`, kind);
  assign(plot.entries, { id, set, fault });
  mustHold(plot, [{ id, kind }, holds.map((held) => held.kind)]);
  writePlaces(plot, { parent: id, ids: holds.map((held) => make(plot, [held, taken])), orders: ordersIn(["", null], { count: holds.length, random: plot.random }) });
  return id;
};

/** Makes things in a place, in order. */
export const insert = (plot: Plot, { things, at }: OpOf<"insert">): void => {
  const [tree, taken] = [treeIn(plot), new Set(thingsIn(plot.entries).keys())];
  place(plot, { tree, things: things.map((thing) => ({ id: make(plot, [thing, taken]), kind: thing.kind })), at });
};
