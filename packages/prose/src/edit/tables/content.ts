import type { DocContent } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { parseMarkdown } from "../../markdown/parse.js";
import { most } from "../../model/numbers.js";
import { isKind, isTable, withAttrs } from "../../model/places.js";
import { Refused } from "../../model/refusal.js";
import { blocksFrom } from "../content.js";
import { withThreads } from "../threads.js";

/** Cells, by their rows. */
export type CellRows = readonly Node[][];

const tableIn = (markdown: string): Node | undefined => {
  const [only, ...more] = parseMarkdown(markdown).blocks;
  return only !== undefined && more.length === 0 && isTable(only) ? only : undefined;
};

const barsIn = (line: string): number => line.split(/(?<!\\)\|/u).length;

/** Lines without a rule as the body of a pipe table. A line without bars is one cell. */
const ruled = (markdown: string): string => {
  const lines = markdown.trim().split("\n").map((line) => line.trim()).map((line) => (line.startsWith("|") ? line : `| ${line} |`));
  const width = most(lines.map(barsIn));
  return [`${"|  ".repeat(width)}|`, `${"|---".repeat(width)}|`, ...lines].join("\n");
};

const withoutEnd = (cells: readonly Node[]): Node[] => cells.slice(0, cells.findLastIndex((cell) => cell.textContent !== "") + 1);

const rowsOf = (table: Node): CellRows => table.children.map((row) => withoutEnd(row.children));

/** The cells of the rows that some content is: a pipe table, or lines with or without bars. */
export const rowsFrom = (content: DocContent): CellRows => {
  const markdown = "markdown" in content ? content.markdown : content.text;
  const table = tableIn(markdown);
  return (table === undefined ? parseMarkdown(ruled(markdown)).blocks : [table]).flatMap(rowsOf);
};

/** Whether a cell can hold a block. */
const canBeInCell = (node: Node): boolean => isKind(node, "paragraph", "bullet", "ordered", "check", "toggle");

/** Blocks that go into a cell. */
export const fitting = (nodes: readonly Node[]): Node[] => {
  if (!nodes.every(canBeInCell)) throw new Refused("wrong_target", { message: "A cell of a table holds paragraphs and lists. Put anything else before or after the table." });
  return [...nodes];
};

/** What some content is in a cell. */
export const textsFrom = (content: DocContent): { texts: Node[]; notices: string[] } => {
  const { blocks, notices } = blocksFrom(content);
  return { texts: fitting(blocks), notices };
};

/** A text in the place of another, if there was one. */
const inPlaceOf = (text: Node, was: Node | null): Node => {
  const id: unknown = was?.attrs.id ?? null;
  return withAttrs(was === null ? text : withThreads(text, was), { id });
};

/** A cell with other texts, which take the place of those it had one by one. */
export const retexted = (cell: Node, texts: readonly Node[]): Node =>
  cell.copy(Fragment.from(texts.map((text, at) => inPlaceOf(text, cell.maybeChild(at)))));
