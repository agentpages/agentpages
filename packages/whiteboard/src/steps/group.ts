import { type Board, ELEMENTS, type ThingOp } from "@agentpages/board";
import { siblingsIn } from "./order.js";

/** Puts two or more elements that stand together into a group, in the place of the one on top. */
export const groupOps = (board: Board, { ids, id }: { ids: readonly string[]; id: string }): ThingOp[] => {
  const groups = [...siblingsIn(board, ids).values()];
  const members = groups.length === 1 ? groups[0] : undefined;
  const last = members !== undefined && members.length >= 2 ? members.at(-1) : undefined;
  if (members === undefined || last === undefined) return [];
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
