import type { Attrs, Node } from "prosemirror-model";
import { hashIn, hashOf } from "../model/hash.js";
import { type Block, blocksOf, depthOf, idOf, isKind, isTable, numbersIn, withAttrs } from "../model/places.js";
import { FILE, schema } from "../model/schema.js";
import { cut } from "../model/text.js";
import { textWithChips } from "../markdown/chips.js";
import { printMarkdown } from "../markdown/quick.js";
import { coverWords } from "./review.js";
import { tableLooks, tableStart } from "./tables.js";

const SHORT = 48;

type Numbers = ReturnType<typeof numbersIn>;

const markerOf = (numbers: Numbers, { node, index }: Block): string => {
  if (isKind(node, "heading")) return `${"#".repeat(Number(node.attrs.level))} `;
  if (isKind(node, "check")) return node.attrs.checked === true ? "- [x] " : "- [ ] ";
  if (isKind(node, "code")) return `\`\`\`${cut(String(node.attrs.language), SHORT)} `;
  if (isKind(node, "ordered")) return `${String(numbers.get(index))}. `;
  const markers: Record<string, string> = { bullet: "- ", quote: "> ", toggle: "<details> ", footnote: `[^${idOf(node)}]: ` };
  return markers[String(node.attrs.kind)] ?? "";
};

const wordsOf = (numbers: Numbers, block: Block): string => {
  const { node } = block;
  if (node.type === schema.nodes.divider) return "---";
  if (node.type === schema.nodes.contents) return "::toc";
  if (node.type === schema.nodes.pending) return `::pending[${cut(String(node.attrs.intent), SHORT)}]`;
  if (node.type === schema.nodes.embed) return `::page{url=${String(node.attrs.url)}}`;
  if (node.type === schema.nodes.picture) return `![${cut(String(node.attrs.alt), SHORT)}](${FILE}${String(node.attrs.file)})`;
  if (isTable(node)) return tableStart(node);
  return markerOf(numbers, block) + cut(textWithChips(node), SHORT);
};

/** Attributes that Markdown has no words for. */
const namedIn = (attrs: Attrs, ...names: string[]): string[] => names.filter((name) => typeof attrs[name] === "string").map((name) => `${name}=${String(attrs[name])}`);

const widthOf = ({ type, attrs }: Node): string[] => (type === schema.nodes.picture && attrs.width !== null ? [`width=${String(attrs.width)}`] : []);

export const headOf = (blocks: readonly Block[], block: Block): string => [`@${idOf(block.node)}`, hashIn(blocks, block), ...namedIn(block.node.attrs, "align"), ...widthOf(block.node), ...coverWords(block.node), ...(isTable(block.node) ? tableLooks(block.node) : [])].join(" ");

const indentOf = ({ node }: Block): string => "  ".repeat(depthOf(node));

/** A block in one line: its id, its hash and how it starts. */
const lineIn = (blocks: readonly Block[]): ((block: Block) => string) => {
  const numbers = numbersIn(blocks);
  return (block) => `${headOf(blocks, block)} ${indentOf(block)}${wordsOf(numbers, block)}`.trimEnd();
};

const EMPTY = 'The document has no text yet. Insert some at { "root": true }.';

/** How every block starts, a line each. */
export const outlineOf = (blocks: readonly Block[]): string => (blocks.length === 0 ? EMPTY : blocks.map(lineIn(blocks)).join("\n"));

/** An item with its number, as it stands alone. */
const numbered = (numbers: Numbers, { node, index }: Block): Node =>
  isKind(node, "ordered") ? withAttrs(node, { start: numbers.get(index) }) : node;

const bodyOf = (numbers: Numbers, block: Block): string[] => {
  const markdown = printMarkdown([numbered(numbers, block)]);
  return markdown === "" ? [] : markdown.split("\n").map((line) => `${indentOf(block)}${line}`.trimEnd());
};

/** Blocks in full: before each one, a line with its id and hash. */
export const viewIn = (blocks: readonly Block[]): ((shown: readonly Block[]) => string) => {
  const numbers = numbersIn(blocks);
  return (shown) => shown.flatMap((block) => [headOf(blocks, block), ...bodyOf(numbers, block)]).join("\n");
};

export const rootLine = (doc: Node): string => [`@root`, hashOf(doc.children), ...namedIn(doc.attrs, "font", "headingFont", "width")].join(" ");

/** The hash of each block, by its id. */
export const hashesIn = (blocks: readonly Block[]): Map<string, string> => new Map(blocks.map((block) => [idOf(block.node), hashIn(blocks, block)]));

/** The blocks that an edit made, changed or removed, a line each. */
export const changeLines = (before: Node, after: Node): string => {
  const was = hashesIn(blocksOf(before));
  const blocks = blocksOf(after);
  const now = hashesIn(blocks);
  const changed = blocks.filter(({ node }) => was.get(idOf(node)) !== now.get(idOf(node)));
  const root = after.sameMarkup(before) ? [] : [rootLine(after)];
  return [...root, ...changed.map(lineIn(blocks)), ...[...was.keys()].filter((id) => !now.has(id)).map((id) => `@gone ${id}`)].join("\n");
};
