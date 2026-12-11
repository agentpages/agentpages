import { Fragment, type Node } from "prosemirror-model";
import { type Written, parseMarkdown } from "../markdown/parse.js";
import { depthOf, isKind, lettersOf, textblock } from "../model/places.js";
import type { Content } from "./types.js";

const LOOKS_WRITTEN = /\*\*\S|^#{1,6} |^[-*] |`\S[^`]*`|\[[^\]]+\]\([^)]+\)/mu;

const TEXT_NOTICE = "`text` is taken as it is, and this one has Markdown in it. Send it as `markdown` to have it read.";

export const textNotices = (text: string): string[] => (LOOKS_WRITTEN.test(text) ? [TEXT_NOTICE] : []);

/** Whether a text says something else as Markdown. */
export const isWritten = (text: string): boolean => !Fragment.from(parseMarkdown(text).blocks).eq(Fragment.from(paragraphs(text)));

/** Text as paragraphs. An empty line ends one. */
const paragraphs = (text: string): Node[] =>
  text
    .split(/\n\s*\n/u)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "")
    .map((paragraph) => textblock({}, lettersOf(paragraph, [])));

export const blocksFrom = (content: Content): Written =>
  "markdown" in content ? parseMarkdown(content.markdown) : { blocks: paragraphs(content.text), notices: textNotices(content.text) };

/** The content of blocks that are but words, with the spaces around them, or null for any others. */
export const wordsFrom = (blocks: readonly Node[], markdown: string): Node[] | null => {
  if (blocks.length > 1 || !blocks.every((node) => isKind(node, "paragraph") && depthOf(node) === 0)) return null;
  const [, before = "", after = ""] = /^([ \t]*).*?([ \t]*)$/su.exec(markdown) ?? [];
  return [...lettersOf(before, []), ...blocks.flatMap((node) => node.children), ...lettersOf(after, [])];
};

/** What goes into a block of code: it is never read, and a fence around it is not part of it. */
export const codeFrom = (content: Content): string => {
  if ("text" in content) return content.text;
  const { blocks } = parseMarkdown(content.markdown);
  return blocks.length === 1 && blocks.every((node) => isKind(node, "code")) ? blocks.map((node) => node.textContent).join("") : content.markdown;
};
