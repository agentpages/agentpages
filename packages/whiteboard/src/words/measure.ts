import type { BoardText } from "@agentpages/board";
import { make } from "@agentpages/parts";
import { lookOf } from "../draw/kinds.js";
import { wordsOf } from "../draw/words.js";

/** Measures words that are not shown, in the letters that they would have. */
export class Measure {
  readonly element: HTMLElement = make("div", { attributes: { class: "text measure", "aria-hidden": "true" } });

  /** How high a text is whose words are broken at its width. */
  heightOf(text: BoardText): number {
    const { words } = wordsOf(text);
    Object.assign(this.element.dataset, lookOf(text));
    this.element.replaceChildren(words);
    return words.offsetHeight;
  }
}
