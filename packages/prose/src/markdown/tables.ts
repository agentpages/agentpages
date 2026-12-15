import type { PhrasingContent, Table, TableCell } from "mdast";
import { type Attrs, Fragment, type Node } from "prosemirror-model";
import { blocksIn, depthOf, isBlank, isKind, lettersOf, numbersIn, textblock, withAttrs } from "../model/places.js";
import { schema } from "../model/schema.js";
import { blankCell, filled, gridOf, isBlankCell, keyOf, rowsOf } from "../model/tables/grid.js";
import type { Level, MarkdownReader } from "./reader.js";
import { wordsOf } from "./words.js";

/** The sign of a list at the start of a line, and what is right of it. */
const ITEM = /^\s*(?:[-*+]|(\d{1,6})[.)])\s+(?:\[([ xX])\]\s+)?(?=\S)/u;

const isBreak = (node: PhrasingContent): boolean => node.type === "html" && ["<br>", "<br/>"].includes(node.value.toLowerCase().replaceAll(" ", ""));

/** What is between the line breaks of a cell. */
const linesOf = (nodes: readonly PhrasingContent[]): PhrasingContent[][] => {
  let line: PhrasingContent[] = [];
  const lines: PhrasingContent[][] = [line];
  for (const node of nodes) {
    if (isBreak(node)) {
      line = [];
      lines.push(line);
    } else line.push(node);
  }
  return lines;
};

const isEscaped = ([first]: readonly PhrasingContent[], { source }: MarkdownReader): boolean => {
  const position = first?.position;
  return position !== undefined && source[position.start.offset ?? 0] === "\\";
};

/** How deep an item is: as its indent says, but at most one deeper than the item before it. */
const depthFor = (indent: number, before: Node | undefined): number =>
  Math.min(Math.ceil(indent / 2), before === undefined || isKind(before, "paragraph") ? 0 : depthOf(before) + 1);

/** What an item is: a task, a bullet, or a number that starts a list unless it goes on with one. */
const kindFor = ({ number, box }: { number?: string | undefined; box?: string | undefined }, before: Node | undefined): Attrs => {
  if (box !== undefined) return { kind: "check", checked: box !== " " };
  if (number === undefined) return { kind: "bullet" };
  const goesOn = before !== undefined && isKind(before, "ordered");
  return { kind: "ordered", start: goesOn || number === "1" ? null : Number(number) };
};

/** A line that is an item of a list. */
const itemOf = (line: Node, before: Node | undefined): Node | undefined => {
  const match = ITEM.exec(line.textContent);
  if (match === null) return undefined;
  const [, number, box] = match;
  const indent = line.textContent.length - line.textContent.trimStart().length;
  return textblock({ ...kindFor({ number, box }, before), depth: depthFor(indent, before) }, line.cut(match[0].length).children);
};

const trimmed = (line: Node): Node => line.cut(line.textContent.length - line.textContent.trimStart().length, line.textContent.trimEnd().length);

/** A paragraph that goes on in another line. */
const continued = (paragraph: Node, line: Node): Node => paragraph.copy(Fragment.from([...paragraph.children, ...lettersOf("\n", []), ...line.children]));

/** The texts of a cell with one more line: an item, the next line of the paragraph before, or a paragraph. An empty line ends a paragraph. */
const withLine = ({ texts, open }: { texts: Node[]; open?: Node }, { line, item }: { line: Node; item: Node | undefined }): { texts: Node[]; open?: Node } => {
  if (item !== undefined) return { texts: [...texts, item] };
  if (isBlank(line)) return { texts };
  const next = open === undefined ? line : continued(open, line);
  return { texts: [...(open === undefined ? texts : texts.slice(0, -1)), next], open: next };
};

const NO_TEXTS: Node[] = [];

/** What is in a cell: paragraphs and lists. */
const textsOf = (nodes: readonly PhrasingContent[], reader: MarkdownReader): Node[] =>
  linesOf(nodes).reduce<{ texts: Node[]; open?: Node }>(
    (made, line) => {
      const words = textblock({}, wordsOf(line, reader));
      return withLine(made, { line: trimmed(words), item: isEscaped(line, reader) ? undefined : itemOf(words, made.texts.at(-1)) });
    },
    { texts: NO_TEXTS },
  ).texts;

const cellOf = ({ children }: TableCell, reader: MarkdownReader): Node => {
  const texts = textsOf(children, reader);
  return texts.length === 0 ? blankCell(schema) : schema.nodes.cell.create(null, texts);
};

/** A pipe table. One whose header is empty has none. */
export const tableFrom = ({ align, children }: Table, { reader, depth }: Level): Node => {
  const sides = [align].flat();
  const aligned = (cell: Node, col: number): Node => {
    const side = sides[col];
    return side === "center" || side === "right" ? withAttrs(cell, { align: side }) : cell;
  };
  const rows = children.map((row) => schema.node("row", null, row.children.map((cell, col) => aligned(cellOf(cell, reader), col))));
  const header = rows.some((row, at) => at === 0 && !row.children.every(isBlankCell));
  const table = schema.node("table", { depth, header }, header ? rows : rows.slice(1));
  return table.copy(Fragment.from(rowsOf(filled(gridOf(table)))));
};

const MARKS: Record<string, (node: Node) => string> = {
  bullet: () => "- ",
  check: ({ attrs }) => `- [${attrs.checked === true ? "x" : " "}] `,
};

/** A cell on one line. */
const lineOf = (cell: Node, wordsIn: (node: Node) => string): string => {
  const blocks = blocksIn(cell, 0);
  const numbers = numbersIn(blocks);
  const lines = blocks.filter(({ node }) => !isBlank(node)).map(({ node, index }, at) => {
    const words = wordsIn(node).replaceAll(/\\?\n/gu, "<br>").replaceAll("|", String.raw`\|`);
    const mark = isKind(node, "ordered") ? `${String(numbers.get(index))}. ` : MARKS[String(node.attrs.kind)]?.(node);
    if (mark !== undefined) return `${at === 0 ? "" : "<br>"}${"  ".repeat(depthOf(node))}${mark}${words}`;
    return `${at === 0 ? "" : "<br><br>"}${words}`;
  });
  return lines.join("");
};

const RULES: Record<string, string> = { center: ":-:", right: "--:" };

const rowOf = (cells: readonly string[]): string => `|${cells.map((cell) => ` ${cell} `).join("|")}|`;

/** A table as a pipe table. A place that a merged cell takes is empty. */
export const tableLines = (table: Node, wordsIn: (node: Node) => string): string => {
  const grid = gridOf(table);
  const columns = Array.from({ length: grid.width }, (_, col) => col);
  const ruleIn = (col: number): string => RULES[String(grid.slots.find((slot) => slot.col === col && slot.colspan === 1)?.node.attrs.align)] ?? "---";
  const cells = new Map(grid.slots.map((slot) => [keyOf(slot), slot.node]));
  const lines = grid.rows.map((_, row) =>
    rowOf(
      columns.map((col) => {
        const cell = cells.get(keyOf({ row, col }));
        return cell === undefined ? "" : lineOf(cell, wordsIn);
      }),
    ),
  );
  const [head, ...body] = table.attrs.header === true ? lines : [rowOf(columns.map(() => "")), ...lines];
  return [head, `|${columns.map(ruleIn).join("|")}|`, ...body].join("\n");
};
