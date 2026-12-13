import type { BoardBox } from "@agentpages/protocol";
import type { Entries, Tree } from "@agentpages/things";
import { type Board, boardOf, boardTree, boxesOf } from "./board.js";

export { ELEMENTS } from "./board.js";

export interface BoardScene extends Board {
  tree: Tree;
  boxes: Map<string, BoardBox>;
}

export const sceneOf = (entries: Entries): BoardScene => {
  const tree = boardTree(entries);
  const board = boardOf(tree);
  return { tree, ...board, boxes: boxesOf(board) };
};

export const ancestors = ({ parentOf }: Board, id: string): string[] => {
  const ids: string[] = [];
  for (let at = parentOf(id); at !== null; at = parentOf(at)) ids.push(at);
  return ids;
};

export const includingMembers = (board: Board, id: string): string[] => [id, ...board.childrenOf(id).flatMap((child) => includingMembers(board, child))];

export const outermost = (board: Board, ids: string[]): string[] => {
  const selected = new Set(ids);
  return ids.filter((id) => !ancestors(board, id).some((parent) => selected.has(parent)));
};
