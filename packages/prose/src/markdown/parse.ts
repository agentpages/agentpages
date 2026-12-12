import type { Link, LinkReference, List, ListItem, Nodes, PhrasingContent, RootContent } from "mdast";
import type { Attrs, Mark, Node } from "prosemirror-model";
import { deeperBy, depthOf, isKind, lettersOf, textblock } from "../model/places.js";
import { LINK_PATTERN, type MarkName, MAX_START, schema } from "../model/schema.js";
import { cut, oneLine } from "../model/text.js";
import { parse, print } from "./dialect.js";
import { nestLists } from "./lists.js";

/** The blocks of some Markdown, without ids, and what its author should know about them. */
export interface Written {
  blocks: Node[];
  notices: string[];
}

interface Reader {
  columns: ReadonlyMap<unknown, number>;
  directives: ReadonlyMap<unknown, string>;
  /** Where the references in the document point to. */
  addresses: ReadonlyMap<string, string>;
  /** The definitions that links use. */
  used: ReadonlySet<Nodes>;
  notices: Set<string>;
}

interface Span {
  reader: Reader;
  marks: readonly Mark[];
}

interface Level {
  reader: Reader;
  depth: number;
}

const everyNode = (node: Nodes): Nodes[] => [node, ...("children" in node ? node.children : []).flatMap(everyNode)];

/** What a document cannot hold stays as it was written: text. */
const asText = (node: Nodes, { reader, why }: { reader: Reader; why: string }): string => {
  const source = print(node);
  reader.notices.add(`${why}, so this is plain text: ${cut(source, 60)}`);
  return source;
};

const BAD_LINK = "A link must start with https://, http://, mailto: or #";
const UNSUPPORTED = "Not supported";

const linkOf = (node: Link | LinkReference, { reader, marks }: Span): Node[] => {
  const href = node.type === "link" ? node.url : String(reader.addresses.get(node.identifier));
  if (!LINK_PATTERN.test(href)) return lettersOf(asText(node, { reader, why: BAD_LINK }), marks);
  const linked = schema.marks.link.create({ href }).addToSet(marks);
  return node.children.length === 0 ? lettersOf(href, linked) : spansOf(node.children, { reader, marks: linked });
};

const otherSpan = (node: PhrasingContent, span: Span): Node[] => {
  if (node.type === "link" || node.type === "linkReference") return linkOf(node, span);
  if (/^<br\s*\/?>/iu.test(print(node))) return lettersOf("\n", span.marks);
  return lettersOf(asText(node, { reader: span.reader, why: UNSUPPORTED }), span.marks);
};

const marked = (mark: MarkName, { reader, marks }: Span): Span => ({ reader, marks: schema.marks[mark].create().addToSet(marks) });

const spanOf = (node: PhrasingContent, span: Span): Node[] => {
  if (node.type === "text") return lettersOf(node.value.replaceAll("\n", " "), span.marks);
  if (node.type === "inlineCode") return lettersOf(node.value, marked("code", span).marks);
  if (node.type === "break") return lettersOf("\n", span.marks);
  if (node.type === "strong") return spansOf(node.children, marked("bold", span));
  if (node.type === "emphasis") return spansOf(node.children, marked("italic", span));
  return node.type === "delete" ? spansOf(node.children, marked("strike", span)) : otherSpan(node, span);
};

const spansOf = (nodes: PhrasingContent[], span: Span): Node[] => nodes.flatMap((node) => spanOf(node, span));

const wordsOf = (nodes: PhrasingContent[], reader: Reader): Node[] => spansOf(nodes, { reader, marks: [] });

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

const startOf = ({ start }: List, before: RootContent | undefined): number | null =>
  typeof start === "number" && (start !== 1 || (before?.type === "list" && before.ordered === true)) ? Math.min(start, MAX_START) : null;

const listOf = (node: List, { level, before }: { level: Level; before: RootContent | undefined }): Node[] => {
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

const textOf = (node: RootContent, { reader, depth }: Level): Node => {
  if (node.type === "paragraph") return textblock({ depth }, wordsOf(node.children, reader));
  if (node.type === "heading") return textblock({ depth, kind: "heading", level: node.depth }, wordsOf(node.children, reader));
  if (node.type === "code") return textblock({ depth, kind: "code", language: oneLine([node.lang, node.meta].join(" ")) }, lettersOf(node.value, []));
  return textblock({ depth }, lettersOf(asText(node, { reader, why: UNSUPPORTED }), []));
};

const otherBlock = (node: RootContent, level: Level): Node[] => {
  if (node.type === "thematicBreak") return [schema.nodes.divider.create({ depth: level.depth })];
  if (level.reader.used.has(node)) return [];
  if (node.type !== "leafDirective" || node.name !== "pending") return [textOf(node, level)];
  const intent = String(level.reader.directives.get(node)).replace(/[^[]*\[?/u, "").replace(/\][^\]]*$/u, "");
  return [schema.nodes.pending.create({ depth: level.depth, intent: oneLine(intent) })];
};

const flow = (nodes: readonly RootContent[], level: Level): Node[] => {
  const all = nestLists(nodes, level.reader.columns);
  return all.flatMap((node, at) => {
    if (node.type === "list") return listOf(node, { level, before: all[at - 1] });
    return node.type === "blockquote" ? quoteOf(node.children, level) : otherBlock(node, level);
  });
};

const isFenced = ([only, ...more]: readonly Node[]): boolean =>
  only !== undefined && more.length === 0 && isKind(only, "code") && /^(?:md|markdown)$/iu.test(String(only.attrs.language));

const mistakesIn = (markdown: string, { blocks, isCut }: { blocks: readonly Node[]; isCut: boolean }): string[] => [
  ...(isCut ? ["A code fence is never closed, so everything after it is code."] : []),
  ...(isFenced(blocks) ? ["All of it is one block of code. For text, send the Markdown without a fence around it."] : []),
  ...(/^[^\n]*\\n[^\n]*$/u.test(markdown) ? [String.raw`It has \n as two characters, which is not a new line.`] : []),
];

/** The blocks of some Markdown. Nothing is an error: what a document cannot hold is text, and a notice says so. */
export const parseMarkdown = (markdown: string): Written => {
  const { tree, columns, directives, isCut } = parse(markdown);
  const nodes = everyNode(tree);
  const linked = new Set(nodes.filter((node) => node.type === "linkReference").map(({ identifier }) => identifier));
  const reader: Reader = {
    columns,
    directives,
    addresses: new Map(nodes.flatMap((node): [string, string][] => (node.type === "definition" ? [[node.identifier, node.url]] : []))),
    used: new Set(nodes.filter((node) => node.type === "definition" && linked.has(node.identifier))),
    notices: new Set(),
  };
  const blocks = flow(tree.children, { reader, depth: 0 });
  return { blocks, notices: [...reader.notices, ...mistakesIn(markdown, { blocks, isCut })] };
};
