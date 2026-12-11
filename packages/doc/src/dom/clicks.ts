import type { EditorView } from "prosemirror-view";
import { tickBox } from "./checkbox.js";
import { attrsOf, blocksOf, type Placed } from "./schema/blocks.js";
import { numbersIn } from "./structure/footnotes.js";
import { jump } from "./structure/jump.js";
import { flip } from "./structure/toggles.js";

/** A click on something in the document. */
interface Click {
  view: EditorView;
  target: Element;
  /** The block it is in. */
  block: Placed;
}

const jumpBack = ({ view, block }: Click): void => {
  const number = numbersIn(view.state.doc).find(({ note }) => note === attrsOf(block.node).id);
  if (number !== undefined) view.domAtPos(number.from).node.parentElement?.scrollIntoView({ behavior: "smooth", block: "center" });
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
    jump(view, target instanceof HTMLElement ? String(target.dataset.note) : "");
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

/** Does what a click on a box, an arrow, a number or a table of contents does. */
export const clickOn = (view: EditorView, event: Event): boolean => {
  const { target: clicked } = event;
  if (!(clicked instanceof Element)) return false;
  const selector = Object.keys(CLICKS).find((one) => clicked.closest(one) !== null);
  const target = selector === undefined ? null : clicked.closest(selector);
  const block = target === null ? undefined : blockAround(view, target);
  if (selector === undefined || target === null || block === undefined) return false;
  event.preventDefault();
  CLICKS[selector]?.({ view, target, block });
  return true;
};
