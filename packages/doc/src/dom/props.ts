import type { Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorProps } from "prosemirror-view";
import { docOf } from "../model/blocks.js";
import { rowsOf } from "../model/outline.js";
import { pasting } from "./paste/paste.js";

const marksOn = (doc: Node, id: string): Decoration[] =>
  rowsOf(doc)
    .filter((row) => row.id === id)
    .map(({ pos, node }) => Decoration.node(pos, pos + node.nodeSize, { "data-refused": "true" }));

/** The marks on the blocks that the Store refuses. */
export const marksOf = (refused: readonly string[]): ((state: EditorState) => DecorationSet) => ({ doc }) =>
  DecorationSet.create(doc, refused.flatMap((id) => marksOn(doc, id)));

const attributesOf = ({ doc }: EditorState): Record<string, string> => ({
  role: "textbox",
  "aria-multiline": "true",
  "aria-label": "Document",
  ...(docOf([]).eq(doc) ? { "data-empty": "true" } : {}),
});

/** How every editor looks and is used. */
export const PROPS: EditorProps = {
  ...pasting,
  attributes: attributesOf,
  handleKeyDown: ({ dom }, { key }) => {
    if (key === "Escape") dom.blur();
    return key === "Escape";
  },
};
