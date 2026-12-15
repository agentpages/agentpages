import { DOC_COLORS } from "@agentpages/protocol";
import type { Attrs, Node, TagParseRule } from "prosemirror-model";
import { type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { schema } from "../schema/schema.js";
import { aroundIn } from "./around.js";

const spanOf = (value: string | null): number => {
  const count = Number(value);
  return Number.isInteger(count) ? Math.min(1000, Math.max(1, count)) : 1;
};

const alignOf = ({ style, dataset }: HTMLElement): string | null => {
  const align = dataset.align ?? style.textAlign;
  return align === "center" || align === "right" ? align : null;
};

const cellAttrs = (element: HTMLElement): Attrs => ({
  colspan: spanOf(element.getAttribute("colspan")),
  rowspan: spanOf(element.getAttribute("rowspan")),
  align: alignOf(element),
  color: DOC_COLORS.find((color) => color === element.dataset.color) ?? null,
});

/** A table has a header when its first row is of header cells. */
const tableAttrs = (element: HTMLElement): Attrs => {
  const first = element.querySelector("tr");
  const isHeader = element.dataset.header !== undefined || element.querySelector("thead") !== null || (first !== null && [...first.children].every((cell) => cell.localName === "th"));
  return { header: isHeader };
};

/** How a table copied from a web page, a spreadsheet or a document is read. */
export const TABLE_RULES: TagParseRule[] = [
  { tag: "table", node: "table", getAttrs: tableAttrs },
  { tag: "colgroup, caption", ignore: true },
  { tag: "tr", node: "row" },
  { tag: "td, th", node: "cell", getAttrs: cellAttrs },
];

const isTabbed = (text: string): boolean => {
  const lines = text.trim().split(/\r?\n/u);
  return lines.length > 1 && lines.every((line) => line.includes("\t"));
};

const cellOf = (words = ""): Node => {
  const trimmed = words.trim();
  return schema.node("cell", null, schema.node("textblock", null, trimmed === "" ? [] : [schema.text(trimmed)]));
};

/** A table of what a spreadsheet copies as text: a row a line, and a tab between cells. */
export const tabbedTable = (state: EditorState, text: string): Transaction | undefined => {
  if (!isTabbed(text) || aroundIn(state) !== undefined) return undefined;
  const lines = text.trim().split(/\r?\n/u).map((line) => line.split("\t"));
  const width = Math.max(...lines.map((line) => line.length));
  const rows = lines.map((line) => schema.node("row", null, Array.from({ length: width }, (_, at) => cellOf(line[at]))));
  const edit = state.tr.replaceSelectionWith(schema.node("table", null, rows));
  return edit.setSelection(TextSelection.near(edit.doc.resolve(edit.selection.from)));
};
