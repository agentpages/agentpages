import { hashOfThing } from "../things/hash.js";
import type { Standing, Tree } from "../things/tree.js";
import { type Plot, standingAt, treeIn } from "./ground.js";
import type { OpOf } from "./ops.js";
import { EditRefused } from "./refusal.js";

const mustMatch = (tree: Tree, [standings, { ifHash, force = false }]: [readonly Standing[], OpOf<"delete">]): void => {
  if (force) return;
  if (ifHash?.length !== standings.length) throw new EditRefused("guard_missing", "A delete takes the hash of each thing as ifHash, in the order of ids: the 8 digits after its id where it is read. Or force: true, for what you just made.");
  for (const [index, standing] of standings.entries()) {
    const now = hashOfThing(tree, standing.thing);
    if (now !== ifHash[index]) throw new EditRefused("guard_mismatch", `${standing.thing.id} changed since it was read: its hash is ${now}, not ${String(ifHash[index])}. Read it again.`);
  }
};

const removed = (plot: Plot, [tree, id]: [Tree, string]): void => {
  plot.entries.set(`${id}/gone`, true);
  for (const { thing } of tree.childrenOf(id)) removed(plot, [tree, thing.id]);
};

/** Removes things with all that they hold. */
export const remove = (plot: Plot, op: OpOf<"delete">): void => {
  const tree = treeIn(plot);
  mustMatch(tree, [op.ids.map((id) => standingAt(tree, id)), op]);
  for (const id of op.ids) removed(plot, [tree, id]);
};
