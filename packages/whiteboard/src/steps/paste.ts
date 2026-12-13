import { type Board, type BoardElement, editBoard, ELEMENTS, type NewThing, readBoard, thingsFromText } from "@agentpages/board";
import type { Point } from "@agentpages/parts";
import type { BoardBox } from "@agentpages/protocol";
import * as Y from "yjs";
import { touches } from "../canvas/camera.js";
import { madeAt } from "../hands/make.js";
import { boxAroundAll, drawnOf } from "../session/places.js";
import { APART, freedThings, shiftedThings, thingsOf } from "./copies.js";

/** The most characters that a note holds. */
const MOST_WORDS = 4000;

const wordsIn = (element: BoardElement): string => ("text" in element ? element.text : "");

/** Elements as a clipboard holds them for a board, and as words for all else. */
export const clipOf = (board: Board, ids: readonly string[]): { things: NewThing[]; words: string } => ({
  things: freedThings(board, ids),
  words: drawnOf(board, ids).map(wordsIn).filter((words) => words !== "").join("\n"),
});

/** A board with nothing but what a clipboard holds, which may come from anywhere. Undefined when no board can have that. */
const boardFrom = (text: string): Board | undefined => {
  const [things, yjs] = [thingsFromText(text), new Y.Doc()];
  if (things === undefined) return undefined;
  const { ok } = editBoard(yjs, { ops: [{ op: "insert", root: ELEMENTS, things, at: { side: "end" } }], random: Math.random });
  return ok ? readBoard(yjs) : undefined;
};

const middleOf = ({ x, y, w, h }: BoardBox): Point => ({ x: x + w / 2, y: y + h / 2 });

/** What is on a clipboard, where it was copied, or in the middle of what is seen when that is elsewhere. */
export const thingsFromClip = (text: string, seen: BoardBox): NewThing[] => {
  const board = boardFrom(text);
  if (board === undefined) return [];
  const ids = board.childrenOf(null);
  const things = thingsOf(board, ids);
  const box = boxAroundAll(board, drawnOf(board, ids));
  if (box === undefined || touches(box, seen)) return things;
  const [from, to] = [middleOf(box), middleOf(seen)];
  return shiftedThings(things, { x: to.x - from.x, y: to.y - from.y });
};

/** Words as a note in the middle of what is seen. */
export const noteFrom = (words: string, seen: BoardBox): NewThing[] => {
  const text = Array.from(words.replaceAll(/\r\n?/gu, "\n").trim()).slice(0, MOST_WORDS).join("");
  if (text === "") return [];
  const note = madeAt("sticky", middleOf(seen));
  return [{ ...note, set: { ...note.set, text } }];
};

const spotsIn = (things: readonly NewThing[]): string[] => {
  const spots: string[] = [];
  for (const { set = {}, holds } of things) {
    if ("at" in set) spots.push(JSON.stringify(set.at));
    if (holds !== undefined) spots.push(...spotsIn(holds));
  }
  return spots;
};

/** The things so far aside that none of them lies just over an element of the board. */
export const clearOf = (board: Board, things: readonly NewThing[]): readonly NewThing[] => {
  const taken = new Set<string>();
  for (const element of board.elements.values()) if ("at" in element) taken.add(JSON.stringify(element.at));
  return spotsIn(things).some((spot) => taken.has(spot)) ? clearOf(board, shiftedThings(things, APART)) : things;
};
