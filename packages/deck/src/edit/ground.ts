import type { RandomNumber } from "../things/order.js";
import { type KindRule, thingsIn, type ThingsRule } from "../things/things.js";
import { type Standing, type Tree, treeOf } from "../things/tree.js";
import { EditRefused } from "./refusal.js";

/** A root of things, as the ops so far leave it. */
export interface Plot {
  root: string;
  rule: ThingsRule;
  /** Its entries, which an op changes. */
  entries: Map<string, unknown>;
  random: RandomNumber;
}

export const treeIn = ({ entries, rule }: Plot): Tree => treeOf({ things: thingsIn(entries), kinds: rule.kinds });

/** What is there with an id. */
export const standingAt = (tree: Tree, id: string): Standing => {
  const standing = tree.standing.get(id);
  if (standing !== undefined) return standing;
  const there = [...tree.standing.keys()].slice(0, 30).join(", ");
  throw new EditRefused("target_none", `There is no ${id}${tree.things.has(id) ? " any more" : ""}. ${there === "" ? "Nothing is there." : `There are: ${there}.`}`);
};

/** What things of a kind may have and hold. */
export const kindRule = ({ root, rule: { kinds } }: Plot, kind: string): KindRule => {
  const found = kinds.get(kind);
  if (found === undefined) throw new EditRefused("kind_unknown", `${root} has no ${kind}. There are: ${[...kinds.keys()].join(", ")}.`);
  return found;
};

/** Refuses things of a kind in one that cannot hold them. Any may stand in none. */
export const mustHold = (plot: Plot, [parent, kinds]: [{ id: string; kind: string } | null, readonly string[]]): void => {
  if (parent === null) return;
  const { holds } = kindRule(plot, parent.kind);
  const unfit = kinds.find((kind) => !holds.includes(kind));
  if (unfit === undefined) return;
  const holders = [...plot.rule.kinds].filter(([, rule]) => rule.holds.includes(unfit)).map(([kind]) => kind);
  throw new EditRefused("parent_unfit", `${parent.id} is a ${parent.kind} and holds no ${unfit}. ${holders.length === 0 ? `A ${unfit} stands in nothing.` : `A ${unfit} stands in none or in: ${holders.join(", ")}.`}`);
};
