import { DOC_ALIGNS, ID_PATTERN, DOC_COLORS, DOC_FONTS, DOC_KINDS, DOC_WIDTHS, type DocKind } from "@agentpages/protocol";
import { type AttributeSpec, Schema } from "prosemirror-model";

export type BlockName = "textblock" | "divider" | "contents" | "pending" | "table" | "picture" | "embed";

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

const valid = (isValid: (value: unknown) => boolean): Pick<AttributeSpec, "validate"> => ({
  validate: (value: unknown) => {
    if (!isValid(value)) throw new RangeError(`Not valid: ${String(value)}`);
  },
});

const oneOf = (...values: unknown[]): AttributeSpec => ({ default: values[0], ...valid((value) => values.includes(value)) });

const COLORED = { attrs: { color: valid((value) => DOC_COLORS.some((color) => color === value)) } };

const isCount = (value: unknown): boolean => typeof value === "number" && /^\d{1,6}$/u.test(String(value));

const ID: AttributeSpec = { default: null, validate: "string|null" };

const PLACE: Record<string, AttributeSpec> = {
  id: ID,
  depth: { default: 0, ...valid(isCount) },
};

const TEXT: Record<string, AttributeSpec> = {
  kind: oneOf(...KINDS),
  level: oneOf(1, 2, 3, 4, 5, 6),
  checked: oneOf(false, true),
  start: { default: null, ...valid((value) => value === null || isCount(value)) },
  language: { default: "", validate: "string" },
  align: oneOf(null, ...DOC_ALIGNS),
};

const isWidth = (value: unknown): boolean => isCount(value) && Number(value) >= COLUMN_WIDTHS[0] && Number(value) <= COLUMN_WIDTHS[1];

const isSpan = (value: unknown): boolean => isCount(value) && Number(value) > 0;

/** What the link of a page that a document shows in a frame looks like. Whether it opens is for its Store to say. */
export const PAGE_LINK: RegExp = /^https?:\/\/[^\s"'<>]{1,2040}$/u;

/** How Markdown and a link name a file of the page, before its id. */
export const FILE = "file:";

const PICTURE: Record<string, AttributeSpec> = {
  file: valid((value) => typeof value === "string" && ID_PATTERN.test(value)),
  alt: { default: "", validate: "string" },
  caption: { default: "", validate: "string" },
  width: { default: null, ...valid((value) => value === null || isWidth(value)) },
  align: oneOf(null, ...DOC_ALIGNS),
};

const CELL: Record<string, AttributeSpec> = {
  column: ID,
  colspan: { default: 1, ...valid(isSpan) },
  rowspan: { default: 1, ...valid(isSpan) },
  align: oneOf(null, "center", "right"),
  color: oneOf(null, ...DOC_COLORS),
  width: { default: null, ...valid((value) => value === null || isWidth(value)) },
};

const LOOKS: Record<string, AttributeSpec> = {
  font: oneOf(null, ...DOC_FONTS),
  headingFont: oneOf(null, ...DOC_FONTS),
  width: oneOf(null, ...DOC_WIDTHS),
};

/**
 * The ProseMirror schema of a document: a flat list of blocks, valid in any order and at any depth, so that no merge
 * of two edits is ever invalid. The deeper blocks right after an item, a quote or a footnote are in it. The kind of a
 * text is an attribute, so that it can change while the block stays the same: `level` is of a heading, `checked` of a
 * check item, `start` of the first item of a numbered list, `language` of code. A line break is a newline in the
 * text. What is in a line but is no word is one letter with a mark, so that it merges as letters do. An attribute that
 * can be null is null by default. A table has rows of cells of texts, any number of each. Every cell says which column it
 * is in, so that a row and a column that two people add at once can be told to lack a cell. A picture shows a file of
 * the page, with words that say what it shows. An embed shows another page, by its link.
 */
export const schema: Schema<BlockName | TablePart | "doc" | "text", MarkName> = new Schema({
  nodes: {
    doc: { content: "block*", attrs: LOOKS },
    textblock: { group: "block", content: "inline*", whitespace: "pre", attrs: { ...PLACE, ...TEXT } },
    divider: { group: "block", attrs: PLACE },
    contents: { group: "block", attrs: PLACE },
    pending: { group: "block", attrs: { ...PLACE, intent: { default: "", validate: "string" } } },
    picture: { group: "block", attrs: { ...PLACE, ...PICTURE } },
    embed: { group: "block", attrs: { ...PLACE, url: valid((value) => typeof value === "string" && PAGE_LINK.test(value)) } },
    table: { group: "block", content: "row*", attrs: { ...PLACE, header: oneOf(true, false) } },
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
