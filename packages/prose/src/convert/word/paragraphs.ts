import { AlignmentType, BorderStyle, HeadingLevel, type IParagraphOptions, Paragraph, type ParagraphChild, TextRun } from "docx";
import type { Node } from "prosemirror-model";
import { depthOf } from "../../model/places.js";
import { type Notes, runsOf } from "./runs.js";

/** The list of numbered items of a document. */
export const ORDERED = "ordered";

/** The style of a paragraph of code. */
export const CODE = "Code";

const STEP = 360;

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];

const ALIGNS: Record<string, IParagraphOptions["alignment"]> = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.BOTH };

const indented = (node: Node, more = 0): IParagraphOptions => ({ indent: { left: STEP * (depthOf(node) + more) } });

const boxOf = (node: Node): ParagraphChild => new TextRun(node.attrs.checked === true ? "☑ " : "☐ ");

/** What a paragraph is, by the kind of its block. */
const KINDS: Record<string, (node: Node) => IParagraphOptions> = {
  heading: (node) => ({ heading: HEADINGS[Number(node.attrs.level) - 1] ?? HeadingLevel.HEADING_6 }),
  bullet: (node) => ({ bullet: { level: depthOf(node) } }),
  ordered: (node) => ({ numbering: { reference: ORDERED, level: depthOf(node) } }),
  check: (node) => indented(node, 1),
  quote: (node) => ({ ...indented(node, 1), border: { left: { style: BorderStyle.SINGLE, size: 12, color: "BBBBBB", space: 8 } } }),
  toggle: (node) => ({ ...indented(node), run: { bold: true } }),
  code: (node) => ({ ...indented(node), style: CODE }),
};

const childrenOf = (node: Node, notes: Notes): ParagraphChild[] => [...(node.attrs.kind === "check" ? [boxOf(node)] : []), ...runsOf(node, notes)];

const alignOf = (node: Node): IParagraphOptions => {
  const alignment = ALIGNS[String(node.attrs.align)];
  return alignment === undefined ? {} : { alignment };
};

/** A block of text as a paragraph of Word. */
export const paragraphOf = (node: Node, notes: Notes): Paragraph =>
  new Paragraph({ ...(KINDS[String(node.attrs.kind)] ?? indented)(node), ...alignOf(node), children: childrenOf(node, notes) });

/** A divider: a paragraph with a line under it. */
export const dividerParagraph = (): Paragraph => new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "BBBBBB", space: 1 } } });
