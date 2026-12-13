import { createBoardDocument } from "@agentpages/board";
import { BOARD } from "@agentpages/protocol";
import type { NewThing } from "@agentpages/things";
import { mountWhiteboardView, whiteboardType } from "@agentpages/whiteboard";
import { type BoardWriter, boardWriter, inserting } from "./drawn-boards.ts";
import { layOut } from "./layout.ts";
import { inside, openStoredView, type OpenView, type Viewing } from "./opened-view.ts";
import { HTML } from "./store.ts";
import { type StoredPage, storePage } from "./stored-page.ts";

const MODELS = new Map([[BOARD, createBoardDocument({ maxElements: 100 }).model]]);

/** A board in a real Store, open in the view of someone who reads it. */
export interface ViewedBoard extends StoredPage, OpenView {
  /** Edits the board as an agent does, until the view shows it. */
  edit: (...ops: Parameters<BoardWriter>) => Promise<void>;
}

export const storeBoard = (): Promise<StoredPage> => storePage({ type: whiteboardType(HTML), ports: { models: MODELS } });

interface BoardToView extends Viewing {
  files?: string[];
}

/** Stores a board with some elements, and pictures by their ids, and opens a view of it. Without elements nobody wrote to it yet. */
export const viewBoard = async (elements: readonly NewThing[] = [], { files = [], ...viewing }: BoardToView = {}): Promise<ViewedBoard> => {
  layOut();
  const [stored, write] = [await storeBoard(), boardWriter()];
  await Promise.all(files.map((id) => stored.putFile({ id, mimeType: "image/png", text: id })));
  if (elements.length > 0) await stored.commit(write(inserting(...elements)));
  const view = await openStoredView(stored, { mount: mountWhiteboardView, models: MODELS.keys(), ...viewing });
  const edit: ViewedBoard["edit"] = async (...ops) => {
    await stored.commit(write(...ops));
    await view.pass();
  };
  return { ...stored, ...view, edit };
};

export interface Named extends NewThing {
  id: string;
}

export const one = (...[id, kind, set = {}]: [id: string, kind: string, set?: Record<string, unknown>]): Named => ({ id, kind, set });

export const SMALL = one("a", "sticky", { at: [0, 0], size: [200, 100] });

/** So far from `SMALL` that a view at 100% has only one of them. */
export const FAR = one("z", "sticky", { at: [9800, 0], size: [200, 100] });

export const canvasOf = (view: ViewedBoard): HTMLElement => inside(view.element, ".canvas");

export const nodeOf = (view: ViewedBoard, id: string): HTMLElement => inside(view.element, `[data-id="${id}"]`);

/** The ids on the canvas in the order they are painted. Those in brackets are hidden. */
export const paintedIn = (view: ViewedBoard): string => [...inside(view.element, ".world").querySelectorAll<HTMLElement>(":scope > *")].map(({ hidden, dataset: { id = "" } }) => (hidden === false ? id : `(${id})`)).join(" ");

/** What is told to a screen reader of everything on the board, in order. */
export const toldIn = (view: ViewedBoard): string[] => [...inside(view.element, ".said").children].map((item) => item.textContent);

const rounded = (value: string): number => Math.round(Number(value) * 100) / 100;

/** Where the board is under the view: how far it was moved, in px, and its scale. */
export const placeOf = (view: ViewedBoard): number[] => [...inside(view.element, ".world").style.transform.matchAll(/-?[\d.]+(?:e-?\d+)?/gu)].map(([value]) => rounded(value));

export const buttonIn = (view: ViewedBoard, name: string): HTMLElement => inside(view.element, `.controls .${name}`);

export const wheel = (view: ViewedBoard, how: WheelEventInit): boolean =>
  !canvasOf(view).dispatchEvent(new WheelEvent("wheel", { clientX: 100, clientY: 50, bubbles: true, cancelable: true, ...how }));

interface Touch extends PointerEventInit {
  at: [number, number];
}

export const touch = (view: ViewedBoard, ...[type, { at: [clientX, clientY], pointerId = 1, ...how }]: ["down" | "move" | "up" | "cancel", Touch]): void => {
  canvasOf(view).dispatchEvent(new PointerEvent(`pointer${type}`, { clientX, clientY, pointerId, bubbles: true, ...how }));
};

export const pressOn = (key: string, how: KeyboardEventInit = {}): boolean => !document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...how }));
