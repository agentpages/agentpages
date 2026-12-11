import type { DocNames } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { labelOf } from "../markdown/naming.js";
import { atomOf, lettersOf } from "../model/places.js";
import { CHIPS } from "../model/schema.js";
import type { Carried } from "./losses.js";

/** What a file is made from: the names chips point to, and what the file keeps. */
export interface Making {
  names: DocNames;
  kept: ReadonlySet<Carried>;
}

const isChip = (name: string): boolean => CHIPS.some((chip) => chip === name);

const DROPPED = ["underline", "color", "highlight"] as const;

const isKept = (name: string, { kept }: Making): boolean => !isChip(name) && !DROPPED.some((feature) => feature === name && !kept.has(feature));

/** A text with every chip as its label, and without the marks a file does not keep. */
const plainText = (text: Node, making: Making): Node[] => {
  const marks = text.marks.filter(({ type }) => isKept(type.name, making));
  const atom = atomOf(text);
  if (atom === undefined || !isChip(atom.type.name)) return [text.mark(marks)];
  return lettersOf(Array.from(text.textContent, () => labelOf(atom, making.names)).join(""), marks);
};

const plainNode = (node: Node, making: Making): Node =>
  node.isTextblock
    ? node.copy(Fragment.from(node.children.flatMap((text) => plainText(text, making))))
    : node.copy(Fragment.from(node.children.map((child) => plainNode(child, making))));

const isWritten = (node: Node): boolean => node.type.name !== "contents" && node.type.name !== "pending";

/** The blocks of a document as a file has them: chips as their labels, without what it does not keep. */
export const plainBlocks = (doc: Node, making: Making): Node[] => doc.children.filter(isWritten).map((node) => plainNode(node, making));
