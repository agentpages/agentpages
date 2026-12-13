import type { BoardChange } from "@agentpages/board";
import { make } from "@agentpages/parts";
import { putInOrder } from "../draw/in-order.js";
import { inWords } from "./said.js";

/** Words that stay are not written, as a browser lays out the list anew for it. */
const say = (item: HTMLElement, words: string): void => {
  if (item.textContent !== words) item.textContent = words;
};

/** The board as a list in words, in the order that it is painted. It has what is out of sight too, which the canvas hides. */
export class Reading {
  readonly element: HTMLElement = make("ol", { attributes: { class: "said", "aria-label": "On the board" } });
  readonly #items = new Map<string, HTMLElement>();

  show({ board, changed, gone, isRearranged }: BoardChange): void {
    for (const id of gone) this.#items.delete(id);
    for (const [id, element] of board.elements) {
      if (!changed.has(id) && !(isRearranged && element.kind === "group")) continue;
      const item = this.#items.get(id) ?? make("li");
      say(item, inWords(board, element));
      this.#items.set(id, item);
    }
    if (isRearranged) putInOrder(this.element, [...board.elements.keys()].flatMap((id) => this.#items.get(id) ?? []));
  }
}
