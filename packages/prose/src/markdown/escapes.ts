import type { Heading, Image, Link, Paragraph, Parents } from "mdast";
import { defaultHandlers, type Info, type State } from "mdast-util-to-markdown";
import { Fragment } from "prosemirror-model";
import { print, type Printer } from "./dialect.js";
import { parseMarkdown, type Written } from "./parse.js";

type Line = Paragraph | Heading;

type Around = [parent: Parents | undefined, state: State, info: Info];

/** Reads Markdown as items of both sorts of list, which is where most of it can be something else. */
const readAsItems = (markdown: string): Written => parseMarkdown(["- ", "* "].map((bullet) => bullet + markdown.replaceAll("\n", "\n  ")).join("\n\n"));

const isSame = (one: Written, other: Written): boolean =>
  one.notices.length === 0 && Fragment.from(one.blocks).eq(Fragment.from(other.blocks));

/** An address is a link even when it is not written as one. */
const plainLink = (...[node, parent, state, info]: [Link, ...Around]): string => defaultHandlers.link(node, parent, state, info).replace(/\[(.*)\]\((?:mailto\\:)?\1\)/u, "$1");

/** A picture, with only what would end its parts escaped. */
const imagePrinted = ({ alt, url, title }: Image): string => {
  const caption = title === null || title === undefined || title === "" ? "" : ` "${title.replaceAll(/["\\]/gu, String.raw`\$&`)}"`;
  return `![${(alt ?? "").replaceAll(/[[\]\\]/gu, String.raw`\$&`)}](${url}${caption})`;
};

/** What the printer may have written without need: an escape, or the brackets of a link whose words are its address. */
const ESCAPES = /\\|&#x|\[([^\]]*)\]\((?:mailto:)?\1\)/u;

const AS_IT_IS: Record<string, Printer> = { text: ({ value }) => String(value), link: plainLink, image: imagePrinted };

/** Escapes only what would not be read back as it is. */
const plainest =
  <T extends Line>(escaping: (...all: [T, ...Around]) => string) =>
  (...[node, parent, state, info]: [T, ...Around]): string => {
    const safe = escaping(node, parent, state, info);
    if (!ESCAPES.test(safe)) return safe.trimEnd();
    const plain = print(node, AS_IT_IS);
    return isSame(readAsItems(plain), readAsItems(safe)) ? plain : safe;
  };

/** Prints the lines of Markdown with as few escapes as they need. */
export const LINES: Record<string, Printer> = {
  image: imagePrinted,
  paragraph: plainest(defaultHandlers.paragraph),
  heading: plainest(defaultHandlers.heading),
};
