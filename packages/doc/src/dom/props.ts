import type { EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorProps } from "prosemirror-view";
import { docOf } from "../model/blocks.js";
import { rowsOf } from "../model/outline.js";
import { pasting } from "./paste/paste.js";

/** What the editor shows besides its document. */
export interface Shown {
  editable: boolean;
  refused: readonly string[];
}

const refusedIn = ({ doc }: EditorState, refused: readonly string[]): DecorationSet =>
  DecorationSet.create(
    doc,
    rowsOf(doc)
      .filter(({ id }) => refused.includes(id))
      .map(({ pos, node }) => Decoration.node(pos, pos + node.nodeSize, { "data-refused": "" })),
  );

const attributesOf = ({ doc }: EditorState): Record<string, string> => ({
  role: "textbox",
  "aria-multiline": "true",
  "aria-label": "Document",
  ...(docOf([]).eq(doc) ? { "data-empty": "" } : {}),
});

/** How the editor looks and is used, as `shown` is at the time. */
export const propsOf = (shown: Shown): EditorProps => ({
  ...pasting,
  attributes: attributesOf,
  editable: () => shown.editable,
  decorations: (state) => (shown.refused.length === 0 ? null : refusedIn(state, shown.refused)),
  handleKeyDown: ({ dom }, { key }) => {
    if (key === "Escape") dom.blur();
    return key === "Escape";
  },
});
