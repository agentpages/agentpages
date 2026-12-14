import type { Board } from "@agentpages/board";
import { inWords } from "../view/said.js";
import { boxAroundAll, drawnOf } from "./places.js";

/** What is selected, in words. */
export const selectionInWords = (board: Board, ids: readonly string[]): string => {
  const shown = [...board.elements.values()].filter(({ id }) => ids.includes(id));
  const [first] = shown;
  if (first === undefined) return "Nothing selected";
  return shown.length > 1 ? `${String(shown.length)} selected` : `${inWords(board, first)}, selected`;
};

/** Where elements are, in words. */
export const placeInWords = (board: Board, ids: readonly string[]): string | undefined => {
  const box = boxAroundAll(board, drawnOf(board, ids));
  if (box === undefined) return undefined;
  const [x, y, w, h] = [box.x, box.y, box.w, box.h].map((side) => String(Math.round(side)));
  return `At ${String(x)}, ${String(y)}, ${String(w)} by ${String(h)}`;
};
