import type { EditorView } from "prosemirror-view";
import { tickBox } from "./checkbox.js";
import { attrsOf, blocksOf, type Placed } from "./schema/blocks.js";
import { numbersIn } from "./structure/footnotes.js";
import { jump } from "./structure/jump.js";
import { flip } from "./structure/toggles.js";

/** A click on something in the document. */
interface Click {
  view: EditorView;
  target: HTMLElement;
  /** The block it is in. */
  block: Placed;
}

const jumpBack = ({ view, block }: Click): void => {
  const number = numbersIn(view.state.doc).find(({ note }) => note === attrsOf(block.node).id);
  const element = number === undefined ? undefined : view.dom.children[view.state.doc.resolve(number.from).index(0)];
  if (element !== undefined) element.scrollIntoView({ behavior: "smooth", block: "center" });
};

const CLICKS: Record<string, (click: Click) => void> = {
  ".checkbox": ({ view, block }) => {
    tickBox(view, block);
  },
  ".arrow": ({ view, block }) => {
    view.dispatch(flip(view.state, block));
  },
  ".back": jumpBack,
  "sup[data-note]": ({ view, target }) => {
    jump(view, String(target.dataset.note));
  },
  "nav a": ({ view, target }) => {
    jump(view, String(target.getAttribute("href")).slice(1));
  },
};

/** The block that something on the screen is in. */
const blockAround = (view: EditorView, element: Element): Placed | undefined => {
  const at = [...view.dom.children].findIndex((block) => block.contains(element));
  return blocksOf(view.state.doc)[at];
};

const match = (clicked: Element): [HTMLElement, (click: Click) => void] | undefined => {
  for (const [selector, run] of Object.entries(CLICKS)) {
    const target = clicked.closest(selector);
    if (target instanceof HTMLElement) return [target, run];
  }
  return undefined;
};

/** Does what a click on a box, an arrow, a number or a table of contents does. */
export const clickOn = (view: EditorView, event: Event): void => {
  if (!(event.target instanceof Element)) return;
  const found = match(event.target);
  if (found === undefined) return;
  const block = blockAround(view, found[0]);
  if (block === undefined) return;
  event.preventDefault();
  found[1]({ view, target: found[0], block });
};
