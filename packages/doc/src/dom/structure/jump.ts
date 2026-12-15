import type { EditorView } from "prosemirror-view";
import { attrsOf, blocksOf } from "../schema/blocks.js";
import { reveal } from "./toggles.js";

/** Brings the block of an id into view. */
export const jump = (view: EditorView, id: string): void => {
  const at = blocksOf(view.state.doc).findIndex(({ node }) => attrsOf(node).id === id);
  const element = view.dom.children[at];
  if (element === undefined) return;
  reveal(view, at);
  element.scrollIntoView({ behavior: "smooth", block: "start" });
};
