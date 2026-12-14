import { type Board, ELEMENTS, type ThingOp } from "@agentpages/board";
import { inOrder } from "./copies.js";

/** Puts two or more elements that stand together into a group, in the place of the one on top. */
export const groupOps = (board: Board, { ids, id }: { ids: readonly string[]; id: string }): ThingOp[] => {
  const members = inOrder(board, ids);
  const last = members.slice(1).at(-1);
  if (last === undefined || new Set(members.map((one) => board.parentOf(one))).size > 1) return Array.of();
  return [
    { op: "insert", root: ELEMENTS, things: [{ id, kind: "group" }], at: { side: "after", of: last } },
    { op: "move", root: ELEMENTS, ids: members, at: { side: "end", in: id } },
  ];
};

/** The groups among some elements. */
export const groupsIn = (board: Board, ids: readonly string[]): string[] =>
  [...board.elements.values()].filter(({ id, kind }) => kind === "group" && ids.includes(id)).map(({ id }) => id);

/** Takes groups away, and leaves what they hold in their place. */
export const ungroupOps = (board: Board, groups: readonly string[]): ThingOp[] =>
  groups.flatMap((group): ThingOp[] => [
    { op: "move", root: ELEMENTS, ids: board.childrenOf(group), at: { side: "before", of: group } },
    { op: "delete", root: ELEMENTS, ids: [group], force: true },
  ]);
