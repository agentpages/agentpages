import { type Board, ELEMENTS, type OrderStep, reordering, steppedTo, type ThingOp } from "@agentpages/board";
import { inOrder } from "./copies.js";

/** What of some elements stands together, by the group that it is in. */
export const siblingsIn = (board: Board, ids: readonly string[]): Map<string | null, string[]> => {
  const siblings = new Map<string | null, string[]>();
  for (const id of inOrder(board, ids)) {
    const parent = board.parentOf(id);
    siblings.set(parent, [...(siblings.get(parent) ?? []), id]);
  }
  return siblings;
};

/** Paints elements over or under others of their group: one step further, or all the way. */
export const orderOps = (board: Board, { ids, step }: { ids: readonly string[]; step: OrderStep }): ThingOp[] =>
  [...siblingsIn(board, ids)].flatMap(([parent, moved]) => {
    const all = board.childrenOf(parent);
    return reordering(all, { root: ELEMENTS, ids: moved, at: steppedTo(step, { all, ids: moved, parent: parent ?? undefined }) });
  });
