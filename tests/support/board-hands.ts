import type { NewThing } from "@agentpages/things";
import { asWorkedIn, drawFrame } from "./worked-in.ts";
import { canvasOf, nodeOf, type ViewedBoard, viewBoard } from "./whiteboard-view.ts";
import type { Viewing } from "./opened-view.ts";

export type Spot = readonly [x: number, y: number];

/** A board that a person may write. A point of it is one px of the view, from 0,0 on. */
export const editBoard = (elements: readonly NewThing[] = [], viewing: Viewing = {}): Promise<ViewedBoard> => {
  asWorkedIn();
  document.elementFromPoint = () => null;
  return viewBoard(elements, { access: "write", ...viewing });
};

/** What is under the pointer wherever it goes. */
export const lieUnder = (board: ViewedBoard, id?: string): void => {
  document.elementFromPoint = () => (id === undefined ? null : nodeOf(board, id));
};

const point = (on: Element, { type, at: [clientX, clientY], ...how }: PointerEventInit & { type: string; at: Spot }): void => {
  on.dispatchEvent(new PointerEvent(type, { clientX, clientY, bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: "mouse", ...how }));
};

type Way = readonly [Spot, ...Spot[]];

/** Presses the pointer at one place and takes it to others, still pressed. */
export const hold = (board: ViewedBoard, ...[[from, ...to], how = {}]: [way: Way, how?: PointerEventInit]): void => {
  const canvas = canvasOf(board);
  point(canvas, { type: "pointerdown", at: from, ...how });
  for (const at of to) {
    point(canvas, { type: "pointermove", at, ...how });
    drawFrame();
  }
};

/** Presses the pointer at one place, takes it to others, and lets go. */
export const drag = (board: ViewedBoard, ...[way, how = {}]: [way: Way, how?: PointerEventInit]): void => {
  hold(board, way, how);
  point(canvasOf(board), { type: "pointerup", at: way.at(-1) ?? way[0], ...how });
};

export const click = (board: ViewedBoard, ...[at, how]: [at: Spot, how?: PointerEventInit]): void => {
  drag(board, [at], how);
};

/** The field that a person types in. */
const fieldIn = (board: ViewedBoard): HTMLTextAreaElement | undefined => board.element.querySelector<HTMLTextAreaElement>(".typing:not([hidden]) textarea") ?? undefined;

/** Types words in place of those that the field has. */
export const type = (board: ViewedBoard, words: string): void => {
  const field = fieldIn(board);
  if (field === undefined) throw new Error("There is nothing to type in.");
  field.value = words;
  field.dispatchEvent(new Event("input", { bubbles: true }));
};

/** Presses a key in the field. */
export const pressInField = (board: ViewedBoard, key: string): void => {
  fieldIn(board)?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
};

/** How often the view saved something. */
export const savesOf = (board: ViewedBoard): number => board.asked.filter((method) => method === "agentpages/state/commit").length;
