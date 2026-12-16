import { ID_PATTERN } from "@agentpages/protocol";
import type { Image, RootContent } from "mdast";
import type { Node } from "prosemirror-model";
import { lettersOf, textblock } from "../model/places.js";
import { FILE, PAGE_LINK, schema } from "../model/schema.js";
import { oneLine } from "../model/text.js";
import { asText, type Level, type MarkdownReader, UNSUPPORTED } from "./reader.js";
import { tableFrom } from "./tables.js";
import { wordsOf } from "./words.js";

type LeafDirective = Extract<RootContent, { type: "leafDirective" }>;

const onlyImage = (node: RootContent): Image | undefined => {
  if (node.type !== "paragraph") return undefined;
  const [image, ...more] = node.children;
  return image?.type === "image" && more.length === 0 ? image : undefined;
};

/** A paragraph that is only a picture of a file of the page, as in `![what it shows](file:chart-png "caption")`. */
const pictureOf = (node: RootContent, { depth }: Level): Node | undefined => {
  const image = onlyImage(node);
  if (image === undefined || !image.url.startsWith(FILE)) return undefined;
  const file = image.url.slice(FILE.length);
  if (!ID_PATTERN.test(file)) return undefined;
  return schema.nodes.picture.create({ depth, file, alt: oneLine(image.alt ?? ""), caption: oneLine(image.title ?? "") });
};

const textOf = (node: RootContent, { reader, depth }: Level): Node => {
  if (node.type === "paragraph") return textblock({ depth }, wordsOf(node.children, reader));
  if (node.type === "heading") return textblock({ depth, kind: "heading", level: node.depth }, wordsOf(node.children, reader));
  if (node.type === "code") return textblock({ depth, kind: "code", language: oneLine([node.lang, node.meta].join(" ")) }, lettersOf(node.value, []));
  return textblock({ depth }, lettersOf(asText(node, { reader, why: UNSUPPORTED }), []));
};

const intentOf = (node: RootContent, { directives }: MarkdownReader): string =>
  oneLine(String(directives.get(node)).replace(/[^[]*\[?/u, "").replace(/\][^\]]*$/u, ""));

const embedOf = (node: LeafDirective, level: Level): Node => {
  const { url } = { ...node.attributes };
  return PAGE_LINK.test(String(url)) ? schema.nodes.embed.create({ depth: level.depth, url }) : textOf(node, level);
};

const DIRECTIVES: Record<string, (node: LeafDirective, level: Level) => Node> = {
  toc: (_, { depth }) => schema.nodes.contents.create({ depth }),
  page: embedOf,
  pending: (node, { reader, depth }) => schema.nodes.pending.create({ depth, intent: intentOf(node, reader) }),
};

const directiveOf = (node: RootContent, level: Level): Node | undefined => {
  if (node.type !== "leafDirective") return undefined;
  const handler = Object.hasOwn(DIRECTIVES, node.name) ? DIRECTIVES[node.name] : undefined;
  return handler === undefined ? undefined : handler(node, level);
};

/** A block that holds no other. */
export const leafOf = (node: RootContent, level: Level): Node[] => {
  if (node.type === "thematicBreak") return [schema.nodes.divider.create({ depth: level.depth })];
  if (level.reader.used.has(node)) return [];
  if (node.type === "table") return [tableFrom(node, level)];
  return [pictureOf(node, level) ?? directiveOf(node, level) ?? textOf(node, level)];
};
