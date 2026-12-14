import { type Board, type BoardElement, boxAround, boxOf } from "@agentpages/board";
import type { Area } from "@agentpages/parts";
import type { BoardBox, BoardPoint } from "@agentpages/protocol";

/** The origin of the board. */
export class Origin implements BoardPoint {
  readonly x = 0;
  readonly y = 0;
}

export const areaOf = ({ x, y, w, h }: BoardBox): Area => ({ left: x, top: y, width: w, height: h });

export const boxIn = ({ left, top, width, height }: Area): BoardBox => ({ x: left, y: top, w: width, h: height });

/** What is drawn of some elements: themselves, and of a group what it holds. */
export const drawnOf = (board: Board, ids: readonly string[]): BoardElement[] =>
  ids.flatMap((id) => {
    const element = board.elements.get(id);
    if (element === undefined) return [];
    return element.kind === "group" ? drawnOf(board, board.childrenOf(id)) : [element];
  });

/** Whether some elements are one text, which has no height of its own. */
export const isOneText = (elements: readonly BoardElement[]): boolean =>
  elements.length === 1 && elements.filter(({ kind }) => kind === "text").length === 1;

/** The box around some elements. None when nothing of them has one. */
export const boxAroundAll = (board: Board, elements: readonly BoardElement[]): BoardBox | undefined => boxAround(elements.flatMap((element) => boxOf(element, board) ?? Array.of()));

/** What an element stands in, from the outside in, and then itself. */
export const pathTo = (board: Board, id: string): string[] => {
  const parent = board.parentOf(id);
  return [...(parent === null ? [] : pathTo(board, parent)), id];
};
