import { ExternalHyperlink, FootnoteReferenceRun, type IRunOptions, type ParagraphChild, TextRun } from "docx";
import type { Mark, Node } from "prosemirror-model";
import { atomOf } from "../../model/places.js";
import { shadesOf } from "./colors.js";

/** The number Word gives each footnote, by its id. */
export type Notes = ReadonlyMap<string, number>;

const has = (text: Node, name: string): boolean => text.marks.some(({ type }) => type.name === name);

const markOf = (text: Node, name: string): Mark | undefined => text.marks.find(({ type }) => type.name === name);

const colorsOf = (text: Node): Pick<IRunOptions, "color" | "highlight"> => {
  const color = shadesOf(markOf(text, "color")?.attrs.color);
  const highlight = shadesOf(markOf(text, "highlight")?.attrs.color);
  return { ...(color === undefined ? {} : { color: color.text }), ...(highlight === undefined ? {} : { highlight: highlight.highlight }) };
};

const styleOf = (text: Node): Omit<IRunOptions, "text" | "break"> => ({
  bold: has(text, "bold"),
  italics: has(text, "italic"),
  strike: has(text, "strike"),
  ...(has(text, "underline") ? { underline: {} } : {}),
  ...(has(text, "code") ? { font: "Courier New" } : {}),
  ...colorsOf(text),
});

/** The lines of a text, each after a break but the first. */
const linesOf = (text: Node): TextRun[] =>
  text.textContent.split("\n").map((line, at) => new TextRun({ text: line, ...styleOf(text), ...(at === 0 ? {} : { break: 1 }) }));

const isAddress = (href: string): boolean => /^(?:https?|mailto):/u.test(href);

const runsOfText = (text: Node, notes: Notes): ParagraphChild[] => {
  const note = atomOf(text);
  if (note?.type.name === "footnote") return [new FootnoteReferenceRun(notes.get(String(note.attrs.note)) ?? 0)];
  const href = String(markOf(text, "link")?.attrs.href ?? "");
  return isAddress(href) ? [new ExternalHyperlink({ link: href, children: linesOf(text) })] : linesOf(text);
};

/** The words of a block of text as runs of Word. */
export const runsOf = (block: Node, notes: Notes): ParagraphChild[] => block.children.flatMap((text) => runsOfText(text, notes));
