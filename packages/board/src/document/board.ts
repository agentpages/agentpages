import type { BoardBox } from "@agentpages/protocol";
import { type DocumentLayout, type Entries, inRoot, thingsIn, type Tree, treeOf } from "@agentpages/things";
import { elementOf } from "../elements/elements.js";
import { KINDS } from "../elements/rules.js";
import type { BoardElement, ElementById } from "../elements/types.js";
import { boxAround, boxOf } from "../geometry/box.js";
import { bundlesIn } from "../geometry/bundle.js";
import { isLineThere, type LineSurroundings } from "../geometry/ends.js";

/** The root of the elements of a board. */
export const ELEMENTS = "elements";

/** How a document holds a board of at most so many elements. */
export const boardLayout = (maxElements: number): DocumentLayout => ({ values: new Map(), things: new Map([[ELEMENTS, { kinds: KINDS, most: maxElements }]]) });

/** What is on a board. */
export interface Board extends LineSurroundings {
  /** Every element that is there, by its id, in the order they are painted: a group, and then what it holds. */
  elements: ReadonlyMap<string, BoardElement>;
  /** The ids of what stands in a group, or in none, in the order they are painted. */
  childrenOf: (group: string | null) => string[];
  /** The group that an element stands in, if any. */
  parentOf: (id: string) => string | null;
}

/** What is where among the things of a board, those that are no whole elements among them. */
export const boardTree = (entries: Entries): Tree => treeOf({ things: thingsIn(inRoot(entries, ELEMENTS)), kinds: KINDS });

const isDrawn = (element: BoardElement, byId: ElementById): boolean => element.kind !== "line" || isLineThere(element, byId);

const fillElements = (tree: Tree, elementAt: ElementById): Map<string, BoardElement> => {
  const elements = new Map<string, BoardElement>();
  const pass = (parent: string | null): void => {
    for (const { thing } of tree.childrenOf(parent)) {
      const element = elementAt(thing.id);
      if (element !== undefined && isDrawn(element, elementAt)) elements.set(thing.id, element);
      pass(thing.id);
    }
  };
  pass(null);
  return elements;
};

/** What a board is whose things stand as in a tree and are some elements. */
export const boardWith = (tree: Tree, elementAt: ElementById): Board => {
  const elements = fillElements(tree, elementAt);
  return {
    elements,
    elementOf: (id) => elements.get(id),
    bundleOf: bundlesIn([...elements.values()].filter((element) => element.kind === "line")),
    childrenOf: (group) => tree.childrenOf(group).map(({ thing }) => thing.id).filter((id) => elements.has(id)),
    parentOf: (id) => tree.standing.get(id)?.parent ?? null,
  };
};

/** What a board is whose things stand so. */
export const boardOf = (tree: Tree): Board => {
  const whole = new Map([...tree.standing].map(([id, { thing }]) => [id, elementOf(thing)]));
  return boardWith(tree, (id) => whole.get(id));
};

/** The box of every element of a board, by its id. A group has that of what it holds, and none while it holds nothing. */
export const boxesOf = (board: Board): Map<string, BoardBox> => {
  const { elements, childrenOf } = board;
  const boxes = new Map<string, BoardBox>();
  const boxIn = (id: string, element: BoardElement): BoardBox | undefined =>
    element.kind === "group" ? boxAround(childrenOf(id).flatMap((child) => boxes.get(child) ?? [])) : boxOf(element, board);
  for (const [id, element] of [...elements].toReversed()) {
    const box = boxIn(id, element);
    if (box !== undefined) boxes.set(id, box);
  }
  return boxes;
};
