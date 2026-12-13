import type { DocContent } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { type Written, parseMarkdown } from "../markdown/parse.js";
import { isKind, lettersOf, textblock } from "../model/places.js";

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

export const blocksFrom = (content: DocContent): Written =>
  "markdown" in content ? parseMarkdown(content.markdown) : { blocks: paragraphs(content.text), notices: textNotices(content.text) };

/** Whether blocks are only words: at most one paragraph. */
export const areWords = (blocks: readonly Node[]): boolean => blocks.length < 2 && blocks.every((node) => isKind(node, "paragraph"));

/** The words that some Markdown is, with the spaces around them, which Markdown does not keep. */
export const wordsFrom = (blocks: readonly Node[], markdown: string): Node[] => [
  ...lettersOf(markdown.replace(/[^ \t].*/su, ""), []),
  ...blocks.flatMap((node) => node.children),
  ...lettersOf(markdown.replace(/.*[^ \t]/su, ""), []),
];

/** What goes into a block of code: it is never read, and a fence around it is not part of it. */
export const codeFrom = (content: DocContent): string => {
  if ("text" in content) return content.text;
  const [only, ...more] = parseMarkdown(content.markdown).blocks;
  return only !== undefined && more.length === 0 && isKind(only, "code") ? only.textContent : content.markdown;
};
