import type { Board } from "@agentpages/board";
import { inWords } from "../view/said.js";
import { boxAroundAll, drawnOf } from "./places.js";

/** What is selected, in words. */
export const selectionInWords = (board: Board, ids: readonly string[]): string => {
  const [first, ...others] = ids.flatMap((id) => board.elements.get(id) ?? []);
  if (first === undefined) return "Nothing selected";
  return others.length > 0 ? `${String(ids.length)} selected` : `${inWords(board, first)}, selected`;
};

/** Where elements are, in words. */
export const placeInWords = (board: Board, ids: readonly string[]): string => {
  const box = boxAroundAll(board, drawnOf(board, ids));
  if (box === undefined) return "";
  const [x, y, w, h] = [box.x, box.y, box.w, box.h].map((side) => String(Math.round(side)));
  return `At ${String(x)}, ${String(y)}, ${String(w)} by ${String(h)}`;
};
