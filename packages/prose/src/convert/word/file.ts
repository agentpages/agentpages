import type { DocExporting } from "@agentpages/protocol";
import { Document, type FileChild, LevelFormat, Packer, type Paragraph } from "docx";
import type { Node } from "prosemirror-model";
import { depthOf, idOf, isFootnote, isTable, runOf } from "../../model/places.js";
import { type Carried, lossesIn } from "../losses.js";
import { plainBlocks } from "../plain.js";
import { CODE, dividerParagraph, ORDERED, paragraphOf } from "./paragraphs.js";
import type { Notes } from "./runs.js";
import { settled } from "./settled.js";
import { tableOf } from "./tables.js";

/** What Word keeps of a document. */
const KEPT: ReadonlySet<Carried> = new Set(["underline", "color", "highlight", "align", "merged", "shading", "width"]);

/** A footnote and the blocks it holds. */
type Note = [Node, ...Node[]];

const notesIn = (blocks: readonly Node[]): Note[] =>
  blocks.flatMap((node, at) => (isFootnote(node) ? [[node, ...runOf(blocks.slice(at + 1), (held) => depthOf(held) > depthOf(node))] satisfies Note] : []));

const childOf = (node: Node, notes: Notes): FileChild => {
  if (isTable(node)) return tableOf(node, notes);
  return node.type.name === "divider" ? dividerParagraph() : paragraphOf(node, notes);
};

const NUMBERED = {
  config: [{ reference: ORDERED, levels: Array.from({ length: 9 }, (_, level) => ({ level, format: LevelFormat.DECIMAL, text: `%${String(level + 1)}.`, style: { paragraph: { indent: { left: 360 * (level + 1), hanging: 260 } } } })) }],
};

const documentOf = (blocks: readonly Node[]): Document => {
  const notes = notesIn(blocks);
  const numbers: Notes = new Map(notes.map(([node], at) => [idOf(node), at + 1]));
  const inNotes = new Set(notes.flat());
  const paragraphsOf = (some: readonly Node[]): Paragraph[] => some.map((node) => paragraphOf(node, numbers));
  return new Document({
    numbering: NUMBERED,
    styles: { paragraphStyles: [{ id: CODE, name: CODE, run: { font: "Courier New" } }] },
    footnotes: Object.fromEntries(notes.map((note, at) => [String(at + 1), { children: paragraphsOf(note) }])),
    sections: [{ children: blocks.filter((node) => !inNotes.has(node)).map((node) => childOf(node, numbers)) }],
  });
};

/** A document that last changed at a time as a Word file, and what it could not carry. */
export const wordFile = async (doc: Node, { names, at }: Pick<DocExporting, "names" | "at">): Promise<{ blob: Uint8Array; losses: string[] }> => ({
  blob: await settled(await Packer.toArrayBuffer(documentOf(plainBlocks(doc, { names, kept: KEPT }))), at),
  losses: lossesIn(doc, KEPT),
});
