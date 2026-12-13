import { type Board, ELEMENTS, type ThingOp } from "@agentpages/board";
import { siblingsIn } from "./order.js";

/** Puts two or more elements that stand together into a group, in the place of the one on top. */
export const groupOps = (board: Board, { ids, id }: { ids: readonly string[]; id: string }): ThingOp[] => {
  const [members = [], ...others] = siblingsIn(board, ids).values();
  const last = members.at(-1);
  if (last === undefined || members.length < 2 || others.length > 0) return [];
  return [
    { op: "insert", root: ELEMENTS, things: [{ id, kind: "group" }], at: { side: "after", of: last } },
    { op: "move", root: ELEMENTS, ids: members, at: { side: "end", in: id } },
  ];
};

/** The groups among some elements. */
export const groupsIn = (board: Board, ids: readonly string[]): string[] => ids.filter((id) => board.elements.get(id)?.kind === "group");

/** Takes groups away, and leaves what they hold in their place. */
export const ungroupOps = (board: Board, groups: readonly string[]): ThingOp[] =>
  groups.flatMap((group): ThingOp[] => [
    { op: "move", root: ELEMENTS, ids: board.childrenOf(group), at: { side: "before", of: group } },
    { op: "delete", root: ELEMENTS, ids: [group], force: true },
  ]);
