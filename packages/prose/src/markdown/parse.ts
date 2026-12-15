import type { FootnoteDefinition, List, ListItem, RootContent } from "mdast";
import type { Attrs, Node } from "prosemirror-model";
import { deeperBy, depthOf, isKind, textblock } from "../model/places.js";
import { MAX_START } from "../model/schema.js";
import { leafOf } from "./leaves.js";
import { nestLists } from "./lists.js";
import { noteFrom } from "./notes.js";
import { type Level, type MarkdownReader, readerOf } from "./reader.js";
import { type Flowing, type Toggle, withToggles } from "./toggles.js";
import { wordsOf } from "./words.js";

/** The blocks of some Markdown, without ids and with its footnotes last, and what its author should know about them. */
export interface Written {
  blocks: Node[];
  notices: string[];
}

/** The text of an item or a quote: the paragraph at its start. */
const leadOf = (held: readonly Node[]): Node | undefined => held.slice(0, 1).find((node) => isKind(node, "paragraph"));

const CHECK_BOX = /^\[([ x])\](?:\s|$)/iu;

/** An item and what it holds. */
const itemOf = (node: ListItem, { level, attrs }: { level: Level; attrs: Attrs }): Node[] => {
  const held = flow(node.children, { ...level, depth: deeperBy(level.depth, 1) });
  const lead = leadOf(held);
  const words = lead ?? textblock({}, []);
  const [box = "", tick] = CHECK_BOX.exec(words.textContent) ?? [];
  const kind = box === "" ? attrs : { kind: "check", checked: tick !== " " };
  return [textblock({ ...kind, depth: level.depth }, words.cut(box.length).children), ...held.filter((block) => block !== lead)];
};

const startOf = ({ start }: List, before: Flowing | undefined): number | null =>
  typeof start === "number" && (start !== 1 || (before?.type === "list" && before.ordered === true)) ? Math.min(start, MAX_START) : null;

const listOf = (node: List, { level, before }: { level: Level; before: Flowing | undefined }): Node[] => {
  const kind = node.ordered === true ? "ordered" : "bullet";
  return node.children.flatMap((item, at) => itemOf(item, { level, attrs: { kind, start: at === 0 ? startOf(node, before) : null } }));
};

/** Every paragraph of a quote is a quote. Anything else in it is held by the one before. */
const quoteOf = (children: RootContent[], { reader, depth }: Level): Node[] => {
  const held = flow(children, { reader, depth: deeperBy(depth, 1) });
  const isQuoted = (block: Node): boolean => isKind(block, "paragraph") && depthOf(block) === depth + 1;
  const blocks = held.map((block) => (isQuoted(block) ? textblock({ kind: "quote", depth }, block.children) : block));
  return leadOf(held) === undefined ? [textblock({ kind: "quote", depth }, []), ...blocks] : blocks;
};

/** A toggle and what it hides. */
const toggleOf = ({ summary, children }: Toggle, { reader, depth }: Level): Node[] => {
  const words = summary.flatMap((node) => (node.type === "paragraph" || node.type === "heading" ? wordsOf(node.children, reader) : []));
  return [textblock({ kind: "toggle", depth }, words), ...flow(children, { reader, depth: deeperBy(depth, 1) })];
};

const noteOf = (node: FootnoteDefinition, reader: MarkdownReader): Node[] => {
  const held = flow(node.children, { reader, depth: 1 });
  const lead = leadOf(held);
  return [textblock({ kind: "footnote", id: noteFrom(node) }, lead?.children ?? []), ...held.filter((block) => block !== lead)];
};

/** Keeps a footnote for the end, where footnotes go. */
const noted = (node: FootnoteDefinition, reader: MarkdownReader): Node[] => {
  for (const block of noteOf(node, reader)) reader.notes.push(block);
  return [];
};

const flow = (nodes: readonly Flowing[], level: Level): Node[] => {
  const all = nestLists(withToggles(nodes, level.reader), level.reader.columns);
  return all.flatMap((node, at) => {
    if (node.type === "list") return listOf(node, { level, before: all[at - 1] });
    if (node.type === "toggle") return toggleOf(node, level);
    if (node.type === "footnoteDefinition") return noted(node, level.reader);
    return node.type === "blockquote" ? quoteOf(node.children, level) : leafOf(node, level);
  });
};

const isFenced = ([only, ...more]: readonly Node[]): boolean =>
  only !== undefined && more.length === 0 && isKind(only, "code") && /^(?:md|markdown)$/iu.test(String(only.attrs.language));

/** The sign of a callout, which a quote begins with in some Markdown. */
const calloutIn = (block: Node): string[] => (isKind(block, "quote") ? (/^\[!\w+\]/u.exec(block.textContent) ?? []) : []);

const mistakesIn = (markdown: string, { blocks, isCut }: { blocks: readonly Node[]; isCut: boolean }): string[] => [
  ...(isCut ? ["A code fence is never closed, so everything after it is code."] : []),
  ...(isFenced(blocks) ? ["All of it is one block of code. For text, send the Markdown without a fence around it."] : []),
  ...(/^[^\n]*\\n[^\n]*$/u.test(markdown) ? [String.raw`It has \n as two characters, which is not a new line.`] : []),
  ...blocks.flatMap(calloutIn).map((sign) => `There are no callouts, so ${sign} stays as text. Start the quote with a bold word in its place, such as > **Note:**`),
];

/** The blocks of some Markdown. Nothing is an error: what a document cannot hold is text, and a notice says so. */
export const parseMarkdown = (markdown: string): Written => {
  const { tree, isCut, reader } = readerOf(markdown);
  const text = flow(tree.children, { reader, depth: 0 });
  const blocks = [...text, ...reader.notes];
  return { blocks, notices: [...reader.notices, ...mistakesIn(markdown, { blocks, isCut })] };
};
