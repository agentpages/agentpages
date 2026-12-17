import { DOC_COLORS } from "@agentpages/protocol";
import type { PhrasingContent } from "mdast";
import type { Mark } from "prosemirror-model";
import { schema } from "../model/schema.js";

const { underline, highlight, color } = schema.marks;

const TAG = /^<(\/?)(u|mark|font)(?:\s+color=["']?(\w+)["']?)?\s*>/u;

const DEFAULT_COLOR = "yellow";

interface Tag {
  name: string;
  isEnd: boolean;
  mark: Mark | undefined;
}

const markOf = (name: string, shade: string): Mark | undefined => {
  if (name === "u") return underline.create();
  if (!DOC_COLORS.some((one) => one === shade)) return undefined;
  return (name === "mark" ? highlight : color).create({ color: shade });
};

const tagOf = (node: PhrasingContent): Tag | undefined => {
  if (node.type !== "html") return undefined;
  const match = TAG.exec(node.value.toLowerCase());
  if (match === null) return undefined;
  const [, end, name, shade = DEFAULT_COLOR] = match;
  return { name: String(name), isEnd: end !== "", mark: markOf(String(name), shade) };
};

/** What is between a tag and the one that ends it. */
export interface Tagged {
  mark: Mark;
  /** The place of the tag that ends it. */
  end: number;
}

/** A tag that nothing has ended yet, and its place. */
interface OpenTag {
  name: string;
  mark: Mark;
  at: number;
}

/** Takes out the last open tag of a name, and those after it. */
const closing = (open: OpenTag[], name: string): OpenTag | undefined => {
  const start = open.findLastIndex((tag) => tag.name === name);
  return start === -1 ? undefined : open.splice(start)[0];
};

const takeTag = (tag: Tag, { at, open, pairs }: { at: number; open: OpenTag[]; pairs: Map<number, Tagged> }): void => {
  if (tag.isEnd) {
    const start = closing(open, tag.name);
    if (start !== undefined) pairs.set(start.at, { mark: start.mark, end: at });
  } else if (tag.mark !== undefined) open.push({ name: tag.name, mark: tag.mark, at });
};

/** The pairs of HTML tags that style words, by the place of the first. */
export const tagsIn = (nodes: readonly PhrasingContent[]): Map<number, Tagged> => {
  const pairs = new Map<number, Tagged>();
  const open = Array.of<OpenTag>();
  for (const [at, node] of nodes.entries()) {
    const tag = tagOf(node);
    if (tag !== undefined) takeTag(tag, { at, open, pairs });
  }
  return pairs;
};

/** The author of a suggestion, as a read shows it. */
const authorOf = ({ by, name }: Mark["attrs"]): string => String(name ?? by).replaceAll('"', "'");

const REVIEW: Partial<Record<string, (attrs: Mark["attrs"]) => [string, string]>> = {
  comment: ({ thread }) => [`<comment thread="${String(thread)}">`, "</comment>"],
  ins: (attrs) => [`<ins s="${String(attrs.s)}" by="${authorOf(attrs)}">`, "</ins>"],
  del: (attrs) => [`<del s="${String(attrs.s)}" by="${authorOf(attrs)}">`, "</del>"],
};

/** The tags that start and end a style. */
export const around = ({ type, attrs }: Mark): [string, string] => {
  const shade = String(attrs.color);
  const review = REVIEW[type.name];
  if (review !== undefined) return review(attrs);
  if (type === underline) return ["<u>", "</u>"];
  if (type === color) return [`<font color="${shade}">`, "</font>"];
  return [shade === DEFAULT_COLOR ? "<mark>" : `<mark color="${shade}">`, "</mark>"];
};

/** Words in the tags of a style. */
export const tagged = (mark: Mark, words: PhrasingContent[]): PhrasingContent[] => {
  const [start, end] = around(mark);
  return [{ type: "html", value: start }, ...words, { type: "html", value: end }];
};
