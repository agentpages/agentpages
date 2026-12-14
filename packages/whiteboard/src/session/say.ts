import type { Board } from "@agentpages/board";
import type { BoardBox } from "@agentpages/protocol";
import { inWords } from "../view/said.js";

/** What is selected, in words. */
export const selectionInWords = (board: Board, ids: readonly string[]): string => {
  const shown = [...board.elements.values()].filter(({ id }) => ids.includes(id));
  const [first] = shown;
  if (first === undefined) return "Nothing selected";
  return shown.length > 1 ? `${String(shown.length)} selected` : `${inWords(board, first)}, selected`;
};

/** Where a box is, in words. */
export const placeInWords = (box: BoardBox): string => {
  const [x, y, w, h] = [box.x, box.y, box.w, box.h].map((side) => String(Math.round(side)));
  return `At ${String(x)}, ${String(y)}, ${String(w)} by ${String(h)}`;
};
