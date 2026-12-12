import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { docOf, idsAt, type Rewritten, sayAgain } from "./again.js";
import { insertBlocks, startOf } from "./flat.js";

/** Blocks of a document that go to another place of it: that of the block `index`. */
export interface Move {
  nodes: readonly Node[];
  index: number;
}

const lettersOf = (text: Y.Text, [start, nodes]: [number, readonly Node[]]): Y.ID[] =>
  nodes.flatMap((node, at) => idsAt(text, [start + startOf(nodes.slice(0, at)), node.content.size]));

/**
 * Writes blocks of a document again where they go, and says that their letters are those that are still where the
 * blocks were. Yjs cannot move a letter.
 */
export const copiesWritten = (text: Y.Text, [doc, { nodes, index }]: [Node, Move]): void => {
  const was = nodes.flatMap(({ attrs }) => {
    const at = doc.children.findIndex((node) => node.attrs.id === attrs.id);
    return lettersOf(text, [startOf(doc.children.slice(0, at)), doc.children.slice(at, at + 1)]);
  });
  const start = startOf(doc.children.slice(0, index));
  insertBlocks(text, [start, nodes]);
  const now = lettersOf(text, [start, nodes]);
  sayAgain(docOf(text), now.flatMap((id, at): Rewritten[] => (was[at] === undefined ? [] : [{ now: id, was: was[at] }])));
};
