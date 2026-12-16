import type { DocNames } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { labelOf } from "../markdown/naming.js";
import { isChip } from "../model/chips.js";
import { lettersOf } from "../model/places.js";
import { schema } from "../model/schema.js";
import type { Carried } from "./losses.js";

/** What a file is made from: the names chips point to, and what the file keeps. */
export interface Making {
  names: DocNames;
  kept: ReadonlySet<Carried>;
}

const DROPPED = ["underline", "color", "highlight"] as const;

const isKept = (name: string, { kept }: Making): boolean => !DROPPED.some((feature) => feature === name && !kept.has(feature));

/** A chip as a page shows it. A mention is of a person whose name is known there, or of someone. */
const shownOf = (chip: Node, names: DocNames): string =>
  chip.type === schema.nodes.mention ? `@${names.people.find(({ id }) => id === chip.attrs.id)?.name ?? "someone"}` : labelOf(chip, names);

/** Words without the marks a file does not keep, and a chip as its label. */
const plainText = (words: Node, making: Making): Node[] => {
  const marks = words.marks.filter(({ type }) => isKept(type.name, making));
  return isChip(words) ? lettersOf(shownOf(words, making.names), marks) : [words.mark(marks)];
};

const plainNode = (node: Node, making: Making): Node =>
  node.isTextblock
    ? node.copy(Fragment.from(node.children.flatMap((text) => plainText(text, making))))
    : node.copy(Fragment.from(node.children.map((child) => plainNode(child, making))));

const isWritten = ({ type }: Node): boolean => !["contents", "pending", "end"].includes(type.name);

/** The blocks of a document as a file has them: chips as their labels, without what it does not keep. */
export const plainBlocks = (doc: Node, making: Making): Node[] => doc.children.filter(isWritten).map((node) => plainNode(node, making));
