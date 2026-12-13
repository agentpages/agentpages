import type { BoardBox } from "@agentpages/protocol";
import type { Entries, PresentThing, Standing, Tree } from "@agentpages/things";
import { elementOf } from "../elements/elements.js";
import type { BoardElement } from "../elements/types.js";
import { type Board, boardOf, boardTree, boardWith, boxesOf } from "./board.js";

export { ELEMENTS } from "./board.js";

export interface BoardScene extends Board {
  tree: Tree;
  boxes: ReadonlyMap<string, BoardBox>;
}

const sceneWith = (tree: Tree, board: Board): BoardScene => {
  let boxes: ReadonlyMap<string, BoardBox> | undefined;
  return {
    tree,
    ...board,
    get boxes() {
      boxes ??= boxesOf(board);
      return boxes;
    },
  };
};

export const sceneOf = (entries: Entries): BoardScene => {
  const tree = boardTree(entries);
  return sceneWith(tree, boardOf(tree));
};

const treeWith = (tree: Tree, written: ReadonlyMap<string, PresentThing>): Tree => {
  const now = (standing: Standing): Standing => ({ ...standing, thing: written.get(standing.thing.id) ?? standing.thing });
  return {
    things: tree.things,
    standing: new Map([...tree.standing].map(([id, standing]) => [id, now(standing)])),
    childrenOf: (parent) => tree.childrenOf(parent).map(now),
  };
};

/** The same scene after properties of some things were written: each stands where it stood. */
export const sceneAfter = (scene: BoardScene, written: ReadonlyMap<string, PresentThing>): BoardScene => {
  const elements = new Map([...written].map(([id, thing]) => [id, elementOf(thing)]));
  const tree = treeWith(scene.tree, written);
  return sceneWith(tree, boardWith(tree, (id) => elements.get(id) ?? scene.elementOf(id)));
};

export const elementsOf = (scene: BoardScene, ids: readonly string[]): BoardElement[] => {
  const order = new Map(ids.map((id, at) => [id, at]));
  return [...scene.elements.values()].filter(({ id }) => order.has(id)).toSorted((one, other) => Number(order.get(one.id)) - Number(order.get(other.id)));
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
