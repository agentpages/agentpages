import { DOC_ALIGNS, DOC_COLORS, DOC_FONTS, DOC_KINDS, DOC_WIDTHS, type DocKind } from "@agentpages/protocol";
import { type AttributeSpec, Schema } from "prosemirror-model";
import { SPLIT_PATTERN } from "./split.js";

export type BlockName = "textblock" | "divider" | "contents" | "pending" | "table";

/** What a table is made of. */
export type TablePart = "row" | "cell";

export type MarkName = "link" | "underline" | "highlight" | "color" | "bold" | "italic" | "strike" | "code" | "footnote";

export type Kind = DocKind | "footnote";

/** What a block of text is. */
export const KINDS: readonly Kind[] = [...DOC_KINDS, "footnote"];

/** The letter that stands for the number of a footnote. The mark `footnote` on it names the block of the note. */
export const FOOTNOTE_LETTER = "\uFFFC";

/** What a link may point to. Any other address, `javascript:` above all, is not a link. */
export const LINK_PATTERN: RegExp = /^(?:https?:\/\/|mailto:|#)\S+$/iu;

/** The narrowest and the widest a column can be made, in pixels. */
export const COLUMN_WIDTHS = [40, 1200] as const;

/** The highest number a list can start at. */
export const MAX_START = 999_999;

/** The deepest a block can be. Each depth is two spaces before every line a block reads as. */
export const MAX_DEPTH = 23;

const valid = (isValid: (value: unknown) => boolean): Pick<AttributeSpec, "validate"> => ({
  validate: (value: unknown) => {
    if (!isValid(value)) throw new RangeError(`Not valid: ${String(value)}`);
  },
});

const oneOf = (values: readonly unknown[]): AttributeSpec => ({ default: values[0], ...valid((value) => values.includes(value)) });

const COLORED = { attrs: { color: valid((value) => DOC_COLORS.some((color) => color === value)) } };

const upTo =
  (most: number) =>
  (value: unknown): boolean =>
    Number.isInteger(value) && Number(value) >= 0 && Number(value) <= most;

/** A whole number of at most six digits. */
const isCount = upTo(999_999);

const ID: AttributeSpec = { default: null, validate: "string|null" };

const PLACE: Record<string, AttributeSpec> = {
  id: ID,
  depth: { default: 0, ...valid(upTo(MAX_DEPTH)) },
};

const TEXT: Record<string, AttributeSpec> = {
  kind: oneOf(KINDS),
  level: oneOf([1, 2, 3, 4, 5, 6]),
  checked: oneOf([false, true]),
  start: { default: null, ...valid((value) => value === null || upTo(MAX_START)(value)) },
  language: { default: "", validate: "string" },
  align: oneOf([null, ...DOC_ALIGNS]),
  split: { default: null, ...valid((value) => value === null || (typeof value === "string" && SPLIT_PATTERN.test(value))) },
};

const isWidth = (value: unknown): boolean => isCount(value) && Number(value) >= COLUMN_WIDTHS[0] && Number(value) <= COLUMN_WIDTHS[1];

const isSpan = (value: unknown): boolean => isCount(value) && Number(value) > 0;

const CELL: Record<string, AttributeSpec> = {
  column: ID,
  colspan: { default: 1, ...valid(isSpan) },
  rowspan: { default: 1, ...valid(isSpan) },
  align: oneOf([null, "center", "right"]),
  color: oneOf([null, ...DOC_COLORS]),
  width: { default: null, ...valid((value) => value === null || isWidth(value)) },
};

const LOOKS: Record<string, AttributeSpec> = {
  font: oneOf([null, ...DOC_FONTS]),
  headingFont: oneOf([null, ...DOC_FONTS]),
  width: oneOf([null, ...DOC_WIDTHS]),
};

/**
 * The ProseMirror schema of a document: a flat list of blocks, valid in any order and at any depth, so that no merge
 * of two edits is ever invalid. The deeper blocks right after an item, a quote or a footnote are in it. The kind of a
 * text is an attribute, so that it can change while the block stays the same: `level` is of a heading, `checked` of a
 * check item, `start` of the first item of a numbered list, `language` of code. `split` says where the letters of a
 * block came from, when an editor moved them there. A line break is a newline in the text. What is in a line but is no
 * word is one letter with a mark, so that it merges as letters do. An attribute that can be null is null by default. A
 * table has rows of cells of texts, any number of each. Every cell says which column it is in, so that a row and a
 * column that two people add at once can be told to lack a cell.
 */
export const schema: Schema<BlockName | TablePart | "doc" | "text", MarkName> = new Schema({
  nodes: {
    doc: { content: "block*", attrs: LOOKS },
    textblock: { group: "block", content: "inline*", whitespace: "pre", attrs: { ...PLACE, ...TEXT } },
    divider: { group: "block", attrs: PLACE },
    contents: { group: "block", attrs: PLACE },
    pending: { group: "block", attrs: { ...PLACE, intent: { default: "", validate: "string" } } },
    table: { group: "block", content: "row*", attrs: { ...PLACE, header: oneOf([true, false]) } },
    row: { content: "cell*", attrs: { id: ID } },
    cell: { content: "textblock*", attrs: CELL },
    text: { group: "inline" },
  },
  marks: {
    link: { attrs: { href: valid((value) => LINK_PATTERN.test(String(value))) }, inclusive: false },
    underline: {},
    highlight: COLORED,
    color: COLORED,
    bold: {},
    italic: {},
    strike: {},
    code: {},
    footnote: { attrs: { note: { validate: "string" } }, inclusive: false },
  },
});
