import type { RootContent } from "mdast";
import type { Node } from "prosemirror-model";
import { lettersOf, textblock } from "../model/places.js";
import { schema } from "../model/schema.js";
import { oneLine } from "../model/text.js";
import { asText, type Level, type MarkdownReader, UNSUPPORTED } from "./reader.js";
import { tableFrom } from "./tables.js";
import { wordsOf } from "./words.js";

const textOf = (node: RootContent, { reader, depth }: Level): Node => {
  if (node.type === "paragraph") return textblock({ depth }, wordsOf(node.children, reader));
  if (node.type === "heading") return textblock({ depth, kind: "heading", level: node.depth }, wordsOf(node.children, reader));
  if (node.type === "code") return textblock({ depth, kind: "code", language: oneLine([node.lang, node.meta].join(" ")) }, lettersOf(node.value, []));
  return textblock({ depth }, lettersOf(asText(node, { reader, why: UNSUPPORTED }), []));
};

const intentOf = (node: RootContent, { directives }: MarkdownReader): string =>
  oneLine(String(directives.get(node)).replace(/[^[]*\[?/u, "").replace(/\][^\]]*$/u, ""));

const DIRECTIVES: Record<string, (node: RootContent, level: Level) => Node> = {
  toc: (_, { depth }) => schema.nodes.contents.create({ depth }),
  pending: (node, { reader, depth }) => schema.nodes.pending.create({ depth, intent: intentOf(node, reader) }),
};

const directiveOf = (node: RootContent): ((node: RootContent, level: Level) => Node) | undefined =>
  node.type === "leafDirective" && Object.hasOwn(DIRECTIVES, node.name) ? DIRECTIVES[node.name] : undefined;

/** A block that holds no other. */
export const leafOf = (node: RootContent, level: Level): Node[] => {
  if (node.type === "thematicBreak") return [schema.nodes.divider.create({ depth: level.depth })];
  if (level.reader.used.has(node)) return [];
  if (node.type === "table") return [tableFrom(node, level)];
  return [(directiveOf(node) ?? textOf)(node, level)];
};
