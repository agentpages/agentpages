import type { NewThing } from "@agentpages/things";
import { asWorkedIn, drawFrame } from "./worked-in.ts";
import { canvasOf, nodeOf, one, placeOf, type ViewedBoard, viewBoard, wheel } from "./whiteboard-view.ts";
import { inside } from "./opened-view.ts";

/** A note in the corner of the board. */
export const NOTE = one("a", "sticky", { at: [0, 0], size: [200, 100], text: "Plan" });

/** A line from the element `a` to the element `b`. */
export const LINE = one("l", "line", { from: { element: "a" }, to: { element: "b" } });

export type Spot = readonly [x: number, y: number];

/** A board that a person may write. A point of it is one px of the view, from 0,0 on. */
export const editBoard = (elements: readonly NewThing[] = [], viewing: Parameters<typeof viewBoard>[1] = {}): Promise<ViewedBoard> => {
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

const goOn = (board: ViewedBoard, ...[to, how]: [to: readonly Spot[], how: PointerEventInit]): void => {
  for (const at of to) {
    point(canvasOf(board), { type: "pointermove", at, ...how });
    drawFrame();
  }
};

/** Presses the pointer at one place and takes it to others, still pressed. */
export const hold = (board: ViewedBoard, ...[[from, ...to], how = {}]: [way: Way, how?: PointerEventInit]): void => {
  point(canvasOf(board), { type: "pointerdown", at: from, ...how });
  goOn(board, to, how);
};

/** Lets go of what is held at one place. */
export const letGo = (board: ViewedBoard, ...[at, how = {}]: [at: Spot, how?: PointerEventInit]): void => {
  point(canvasOf(board), { type: "pointerup", at, ...how });
};

/** Presses the pointer at one place, takes it to others, and lets go. */
export const drag = (board: ViewedBoard, ...[way, how = {}]: [way: Way, how?: PointerEventInit]): void => {
  hold(board, way, how);
  letGo(board, way.at(-1) ?? way[0], how);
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

/** The handle on a side or a corner of what is selected. */
export const gripOf = (board: ViewedBoard, name: string): HTMLElement => inside(board.element, `[data-handle="${name}"]`);

/** What was told last to who does not see the board. */
export const spokenIn = (board: ViewedBoard): string => inside(board.element, ".spoken").textContent;

/** Takes the mouse over the board without pressing it. */
export const hover = (board: ViewedBoard): void => {
  point(canvasOf(board), { type: "pointermove", at: [0, 0], buttons: 0 });
};

/** The handle on one end of the line that is selected. */
export const lineEnd = (board: ViewedBoard, end: "from" | "to"): HTMLElement => inside(board.element, `[data-end="${end}"]`);

/** Takes a handle from one place to another. */
export const pullHandle = (board: ViewedBoard, ...[handle, [from, ...to], how = {}]: [handle: HTMLElement, way: Way, how?: PointerEventInit]): void => {
  point(handle, { type: "pointerdown", at: from, ...how });
  goOn(board, to, how);
  letGo(board, to.at(-1) ?? from, how);
};

/** Where the outlines are of what is selected. */
export const outlinesIn = (board: ViewedBoard): string[] => Array.from(board.element.querySelectorAll<HTMLElement>(".outline:not([hidden])"), ({ style }) => style.transform);

/** Puts the corner of the board, 0,0, in the corner of the view. */
export const goToCorner = (board: ViewedBoard): void => {
  const [deltaX = 0, deltaY = 0] = placeOf(board);
  wheel(board, { deltaX, deltaY });
};

/** A board that a person may write, with its corner, 0,0, in the corner of the view. */
export const editFromCorner = async (...given: Parameters<typeof editBoard>): Promise<ViewedBoard> => {
  const board = await editBoard(...given);
  goToCorner(board);
  return board;
};
