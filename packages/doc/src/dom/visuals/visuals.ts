import { DOMSerializer, type Node } from "prosemirror-model";
import { type EditorState, Plugin } from "prosemirror-state";
import { Decoration, DecorationSet, type NodeView } from "prosemirror-view";
import type { VisualPorts } from "../behavior.js";
import { isCode, selectedBlock } from "../schema/blocks.js";
import { CodeView } from "./code-view.js";
import { embeds } from "./embed-insert.js";
import { highlight } from "./highlight.js";
import { PictureView } from "./picture-view.js";
import { pictures } from "./pictures.js";

/** A block of text as its schema shows it, made again when its attributes change. */
const plainView = (node: Node): NodeView => {
  const { dom, contentDOM } = DOMSerializer.renderSpec(document, node.type.spec.toDOM?.(node) ?? ["p", 0]);
  return { dom, ...(contentDOM === undefined ? {} : { contentDOM }), update: (next) => next.sameMarkup(node) };
};

/** The code that the caret is in shows its source, even when it is drawn. */
const editingOf = (state: EditorState): DecorationSet => {
  const { $from } = state.selection;
  const block = selectedBlock(state);
  if (!isCode(block) || $from.depth < 1) return DecorationSet.empty;
  const pos = $from.before($from.depth);
  return DecorationSet.create(state.doc, [Decoration.node(pos, pos + block.nodeSize, { class: "editing" })]);
};

/** Code drawn as what it describes, highlighted words, and pictures. */
export const visuals = ({ files, random, frames, scriptsOrigin }: VisualPorts): Plugin[] => [
  highlight(),
  embeds(frames),
  ...pictures({ files, random }),
  new Plugin({
    props: {
      decorations: editingOf,
      nodeViews: {
        textblock: (node, ...[view, getPos]) => (isCode(node) ? new CodeView(node, { view, place: getPos, around: { scriptsOrigin, ...(files && { files }) } }) : plainView(node)),
        picture: (node, ...[view, getPos]) => new PictureView(node, { view, place: getPos, files }),
      },
    },
  }),
];
