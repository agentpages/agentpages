import type { Node } from "prosemirror-model";
import { CHIPS } from "./schema.js";

/** A chip in a document, and where it is. */
export interface Chip {
  node: Node;
  from: number;
}

export const isChip = ({ type }: Node): boolean => CHIPS.some((name) => name === type.name);

/** Every chip of a document. */
export const chipsIn = (doc: Node): Chip[] => {
  const all: Chip[] = [];
  doc.descendants((node, from) => {
    if (isChip(node)) all.push({ node, from });
  });
  return all;
};
