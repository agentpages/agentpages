import type { Nodes, Root } from "mdast";
import type { Node } from "prosemirror-model";
import { cut } from "../model/text.js";
import { parse, print } from "./dialect.js";

/** What reading a piece of Markdown knows of all of it. */
export interface MarkdownReader {
  source: string;
  columns: Map<unknown, number>;
  directives: Map<unknown, string>;
  /** Where the references in the document point to. */
  addresses: ReadonlyMap<string, string>;
  /** The definitions that links use. */
  used: ReadonlySet<Nodes>;
  /** The footnotes so far. */
  notes: Node[];
  notices: Set<string>;
}

export const UNSUPPORTED = "Not supported";

/** What a document cannot hold stays as it was written: text. */
export const asText = (node: Nodes, { reader, why }: { reader: MarkdownReader; why: string }): string => {
  const source = print(node);
  reader.notices.add(`${why}, so this is plain text: ${cut(source, 60)}`);
  return source;
};

/** Where in a document something is read. */
export interface Level {
  reader: MarkdownReader;
  depth: number;
}

const everyNode = (node: Nodes): Nodes[] => [node, ...("children" in node ? node.children : []).flatMap(everyNode)];

/** Begins to read some Markdown. */
export const readerOf = (markdown: string): { tree: Root; isCut: boolean; reader: MarkdownReader } => {
  const { tree, columns, directives, isCut } = parse(markdown);
  const nodes = everyNode(tree);
  const linked = new Set(nodes.filter((node) => node.type === "linkReference").map(({ identifier }) => identifier));
  const definitions = nodes.filter((node) => node.type === "definition");
  const reader: MarkdownReader = {
    source: markdown,
    columns,
    directives,
    addresses: new Map(definitions.map(({ identifier, url }) => [identifier, url])),
    used: new Set(definitions.filter(({ identifier }) => linked.has(identifier))),
    notes: [],
    notices: new Set(),
  };
  return { tree, isCut, reader };
};
