import { type Board, type BoardChange, type BoardElement, boxAround, boxOf, lineEnds } from "@agentpages/board";
import { make, type Pictures } from "@agentpages/parts";
import type { BoardBox } from "@agentpages/protocol";
import { touches } from "../canvas/camera.js";
import type { World } from "../canvas/canvas.js";
import { type RoomyWords, fitWords } from "./fit.js";
import { putInOrder } from "./in-order.js";
import { draw, type DrawnElement } from "./kinds.js";
import { liftedWith } from "./lift.js";
import { lineBox } from "./line.js";

/** An element as it stands on the board. */
interface Placed {
  element: BoardElement;
  node: HTMLElement;
  box: BoardBox;
  /** Where its margins put it, from which it is moved while a person holds it. */
  laid: BoardBox;
  /** Words that were not made to fit yet, as nothing that is hidden has a size. */
  words: RoomyWords | undefined;
}

/**
 * Places an element by its margins. One that is positioned is a layer of its own for a browser, and to put thousands of
 * them together takes it longer than a frame. Those that are lifted have one, and go from there with no new layout.
 */
const putAt = (one: Placed, isLifted: boolean): void => {
  const { box } = one;
  if (!isLifted) one.laid = box;
  Object.assign(one.node.style, {
    margin: `${String(one.laid.y)}px 0 0 ${String(one.laid.x)}px`,
    width: `${String(box.w)}px`,
    height: `${String(box.h)}px`,
    transform: isLifted ? `translate(${String(box.x - one.laid.x)}px, ${String(box.y - one.laid.y)}px)` : "",
  });
};

const withoutPlace = (element: BoardElement): string => JSON.stringify({ ...element, at: undefined });

/** Whether an element is the same but for its place. A line has none of its own. */
const isOnlyMoved = (was: BoardElement, now: BoardElement): boolean => "at" in now && withoutPlace(was) === withoutPlace(now);

/** How far past its box an element may be drawn: half of a 220 px line label. */
const SPILL = 110;

/** How far from its corner the world reaches at first, in each direction. */
const NEAR = 2 ** 14;

const farthest = ({ x, y, w, h }: BoardBox): number => Math.max(-x, -y, x + w, y + h);

const located = (element: BoardElement, board: Board): DrawnElement | undefined => {
  if (element.kind === "line") {
    const ends = lineEnds(element, board);
    return ends === undefined ? undefined : { element, box: lineBox(ends), ends };
  }
  const box = boxOf(element, board);
  return box === undefined ? undefined : { element, box };
};

/** Everything on a board as it is drawn, each element in a node of its own with its id. A group is seen only by what it holds. */
export class Scene implements World {
  readonly element: HTMLElement = make("div", { attributes: { class: "world", "aria-hidden": "true" } });
  readonly #pictures: Pictures;
  #placed = new Map<string, Placed>();
  #reach = 0;

  constructor(pictures: Pictures) {
    this.#pictures = pictures;
    this.#stretch(NEAR);
  }

  /** Draws what changed of a board, and nothing else. What a person holds changes again soon. */
  draw({ board, changed }: BoardChange, isHeld = false): void {
    for (const [id, element] of board.elements) if (changed.has(id)) this.#draw(element, board);
    this.#arrange(board.elements.keys());
    const lifted = liftedWith(isHeld ? changed : new Set(), this.#placed);
    for (const [id, one] of this.#placed) {
      one.node.toggleAttribute("data-lifted", lifted.has(id));
      if (changed.has(id)) putAt(one, lifted.has(id));
    }
  }

  box(): BoardBox | undefined {
    return boxAround(Array.from(this.#placed.values(), ({ box }) => box));
  }

  boxOf(id: string | undefined): BoardBox | undefined {
    for (const [key, { box }] of this.#placed) if (key === id) return box;
    return undefined;
  }

  /** The elements that a part of the board touches. */
  idsIn(part: BoardBox): string[] {
    return [...this.#placed].filter(([, { box }]) => touches(box, part)).map(([id]) => id);
  }

  /** Hides the words of one element, over which a person types. */
  hideWords(typed?: string): void {
    for (const [id, { node }] of this.#placed) node.toggleAttribute("data-typed", id === typed);
  }

  show(part: BoardBox): void {
    const reach = { x: part.x - SPILL, y: part.y - SPILL, w: part.w + 2 * SPILL, h: part.h + 2 * SPILL };
    const shown = [...this.#placed.values()].filter(({ node, box }) => {
      const isSeen = touches(box, reach);
      node.hidden = !isSeen;
      return isSeen;
    });
    fitWords(shown.flatMap(({ words }) => words ?? []));
    for (const one of shown) one.words = undefined;
  }

  #draw(element: BoardElement, board: Board): void {
    const drawn = located(element, board);
    if (drawn === undefined) return;
    const { box } = drawn;
    while (farthest(box) > this.#reach) this.#stretch(this.#reach * 2);
    const was = this.#placed.get(element.id);
    const { node, laid } = was ?? { node: make("div", { attributes: { "data-id": element.id } }), laid: box };
    const words = was !== undefined && isOnlyMoved(was.element, element) ? was.words : draw(drawn, { node, pictures: this.#pictures });
    this.#placed.set(element.id, { element, node, box, laid, words });
  }

  /** Makes the world reach farther, as it cuts off what is outside it. */
  #stretch(reach: number): void {
    this.#reach = reach;
    this.element.style.setProperty("--reach", `${String(reach)}px`);
  }

  #arrange(ids: Iterable<string>): void {
    this.#placed = new Map([...ids].flatMap((id) => {
      const one = this.#placed.get(id);
      return one === undefined ? [] : [[id, one]];
    }));
    putInOrder(this.element, Array.from(this.#placed.values(), ({ node }) => node));
  }
}
