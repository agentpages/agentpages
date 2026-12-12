import type { Html, RootContent } from "mdast";
import { parse } from "./dialect.js";
import type { MarkdownReader } from "./reader.js";

/** What opens and closes: `<details>` in Markdown. */
export interface Toggle {
  type: "toggle";
  /** What is always shown. */
  summary: RootContent[];
  children: Flowing[];
}

export type Flowing = RootContent | Toggle;

type Part = { tag: string } | { node: Flowing };

const TAGS = /(<details\b[^>]*>|<\/details>|<summary\b[^>]*>.*?<\/summary>)/isu;

const isTag = (text: string): boolean => /^<\/?(?:details|summary)\b/iu.test(text);

/** Markdown within a piece of HTML. */
const within = (markdown: string, reader: MarkdownReader): RootContent[] => {
  const { tree, columns, directives } = parse(markdown);
  for (const [node, column] of columns) reader.columns.set(node, column);
  for (const [node, source] of directives) reader.directives.set(node, source);
  return tree.children;
};

const partsOf = (node: Flowing, reader: MarkdownReader): Part[] => {
  if (node.type !== "html" || !TAGS.test(node.value)) return [{ node }];
  return node.value
    .split(TAGS)
    .filter((piece) => piece.trim() !== "")
    .flatMap((piece): Part[] => (isTag(piece) ? [{ tag: piece }] : within(piece, reader).map((inner) => ({ node: inner }))));
};

const asHtml = (value: string): Html => ({ type: "html", value });

/** A toggle that is not closed yet, and the tag it began with. */
interface Open {
  tag: string;
  toggle: Toggle;
}

/** What a toggle is when nothing closes it. */
const unclosed = ({ tag, toggle }: Open): Flowing[] => [asHtml(tag), ...toggle.summary, ...toggle.children];

const summaryIn = (tag: string, reader: MarkdownReader): RootContent[] => within(tag.replaceAll(/<\/?summary\b[^>]*>/giu, "").trim(), reader);

const nested = (parts: readonly Part[], reader: MarkdownReader): Flowing[] => {
  const all: Flowing[] = [];
  const open: Open[] = [];
  const add = (nodes: readonly Flowing[]): void => {
    const into = open.at(-1)?.toggle.children ?? all;
    for (const node of nodes) into.push(node);
  };
  const take = (tag: string): void => {
    const last = open.at(-1);
    if (/^<details/iu.test(tag)) open.push({ tag, toggle: { type: "toggle", summary: [], children: [] } });
    else if (last === undefined) add([asHtml(tag)]);
    else if (/^<summary/iu.test(tag)) last.toggle.summary = summaryIn(tag, reader);
    else add(open.splice(-1).map(({ toggle }) => toggle));
  };
  for (const part of parts) {
    if ("tag" in part) take(part.tag);
    else add([part.node]);
  }
  while (open.length > 0) add(open.splice(-1).flatMap(unclosed));
  return all;
};

/** Finds the toggles among some nodes. */
export const withToggles = (nodes: readonly Flowing[], reader: MarkdownReader): Flowing[] => nested(nodes.flatMap((node) => partsOf(node, reader)), reader);
