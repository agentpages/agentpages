import { type BoardChange, type BoardElement, boxAround, boxOf, type ElementById } from "@agentpages/board";
import { make, type Pictures } from "@agentpages/parts";
import type { BoardBox } from "@agentpages/protocol";
import { touches } from "../canvas/camera.js";
import type { World } from "../canvas/canvas.js";
import { type RoomyWords, fitWords } from "./fit.js";
import { putInOrder } from "./in-order.js";
import { draw } from "./kinds.js";

/** An element as it stands on the board. */
interface Placed {
  node: HTMLElement;
  box: BoardBox;
  /** Words that were not made to fit yet, as nothing that is hidden has a size. */
  words: RoomyWords | undefined;
}

/**
 * Places an element by its margins. One that is positioned is a layer of its own for a browser, and to put thousands of
 * them together takes it longer than a frame.
 */
const putAt = ({ style }: HTMLElement, { x, y, w, h }: BoardBox): void => {
  Object.assign(style, { margin: `${String(y)}px 0 0 ${String(x)}px`, width: `${String(w)}px`, height: `${String(h)}px` });
};

/** How far from its corner the world reaches at first, in each direction. */
const NEAR = 2 ** 14;

const farthest = ({ x, y, w, h }: BoardBox): number => Math.max(-x, -y, x + w, y + h);

/** Everything on a board as it is drawn, each element in a node of its own with its id. A group is seen only by what it holds. */
export class Scene implements World {
  readonly element: HTMLElement = make("div", { attributes: { class: "world" } });
  readonly #pictures: Pictures;
  #placed = new Map<string, Placed>();
  #reach = 0;

  constructor(pictures: Pictures) {
    this.#pictures = pictures;
    this.#stretch(NEAR);
  }

  /** Draws what changed of a board, and nothing else. */
  draw({ board, changed, isRearranged }: BoardChange): void {
    const elementOf: ElementById = (id) => board.elements.get(id);
    for (const id of changed) {
      const element = elementOf(id);
      if (element !== undefined) this.#draw(element, elementOf);
    }
    if (isRearranged) this.#arrange(board.elements.keys());
  }

  box(): BoardBox | undefined {
    return boxAround(Array.from(this.#placed.values(), ({ box }) => box));
  }

  boxOf(id: string): BoardBox | undefined {
    return this.#placed.get(id)?.box;
  }

  show(part: BoardBox): void {
    const shown = [...this.#placed.values()].filter(({ node, box }) => {
      const isSeen = touches(box, part);
      if (node.hidden === isSeen) node.hidden = !isSeen;
      return isSeen;
    });
    fitWords(shown.flatMap(({ words }) => words ?? []));
    for (const one of shown) one.words = undefined;
  }

  #draw(element: BoardElement, elementOf: ElementById): void {
    const box = boxOf(element, elementOf);
    if (box === undefined) return;
    const node = this.#placed.get(element.id)?.node ?? make("div", { attributes: { "data-id": element.id } });
    putAt(node, box);
    if (farthest(box) > this.#reach) this.#stretch(2 ** Math.ceil(Math.log2(farthest(box))));
    this.#placed.set(element.id, { node, box, words: draw(element, { node, box, elementOf, pictures: this.#pictures }) });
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
