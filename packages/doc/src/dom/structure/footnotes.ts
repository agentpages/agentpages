import type { Node } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { attrsOf, blocksOf, endOf, isFootnote } from "../schema/blocks.js";
import { schema } from "../schema/schema.js";

/** Where in the text the number of a footnote is. */
interface NumberPlace {
  note: unknown;
  from: number;
  to: number;
}

const key: PluginKey<DecorationSet> = new PluginKey("footnotes");

export const numbersIn = (doc: Node): NumberPlace[] => {
  const places: NumberPlace[] = [];
  doc.descendants((node, from) => {
    const mark = schema.marks.footnote.isInSet(node.marks);
    if (mark !== undefined) places.push({ note: mark.attrs.note, from, to: from + node.nodeSize });
  });
  return places;
};

const numbered = (doc: Node): DecorationSet => {
  const places = numbersIn(doc);
  const notes = blocksOf(doc).filter(({ node }) => isFootnote(node));
  const ids = new Set(notes.map(({ node }) => attrsOf(node).id));
  const order = [...new Set(places.map(({ note }) => note))].filter((note) => ids.has(note));
  const styleOf = (note: unknown): string => `--number: "${order.includes(note) ? order.indexOf(note) + 1 : "–"}"`;
  return DecorationSet.create(doc, [
    ...places.map(({ note, from, to }) => Decoration.inline(from, to, { class: "number", style: styleOf(note) })),
    ...notes.map((block) => Decoration.node(block.pos, endOf(block), { style: styleOf(attrsOf(block.node).id) })),
  ]);
};

/** Numbers the footnotes, in the order of the text. */
export const footnotes = (): Plugin =>
  new Plugin({
    key,
    state: {
      init: (...[, { doc }]) => numbered(doc),
      apply: (transaction, before) => (transaction.docChanged ? numbered(transaction.doc) : before),
    },
    props: { decorations: (state) => key.getState(state) },
  });
