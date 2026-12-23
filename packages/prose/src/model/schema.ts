import { DOC_ALIGNS, DOC_COLORS, DOC_FONTS, DOC_KINDS, DOC_WIDTHS, type DocKind, ID_PATTERN } from "@agentpages/protocol";
import { type Attrs, type AttributeSpec, type MarkSpec, type NodeSpec, Schema } from "prosemirror-model";

export type BlockName = "textblock" | "divider" | "contents" | "pending" | "picture" | "embed" | "table" | "end";

/** What a table is made of. */
export type TablePart = "row" | "cell";

/** The spans that are marks of letters. */
export type SpanMark = "link" | "comment" | "ins" | "del";

export type MarkName = SpanMark | "underline" | "highlight" | "color" | "bold" | "italic" | "strike" | "code";

/** The marks that the words of a slide have and a document has not: `script`, letters set higher or lower, and `look`, how some look beside the others. */
export type LookMarkName = "script" | "look";

/**
 * What stays with its letters whatever others write, where the other marks are attributes of letters in a Yjs text. A
 * marker has spans too, for its block: `set` proposes other attributes for that, and `move` another place, after the
 * sibling it names, or first.
 */
export type SpanName = SpanMark | "set" | "move";

/** A span that something has: its kind and fields. */
export interface Cover {
  kind: SpanName;
  fields: Attrs;
}

/** What a chip is: a day, a person, a choice of a list, or a tab. */
export const CHIPS = ["date", "mention", "pick", "tab"] as const;

export type ChipName = (typeof CHIPS)[number];

/**
 * What stands in a line for itself and is no word. `footnote` is the number of one, and `note` the id of its block. A
 * chip holds the ids of what it names, whose names may change.
 */
export type AtomName = "footnote" | ChipName;

export const ATOM_NAMES: readonly AtomName[] = ["footnote", ...CHIPS];

export type Kind = DocKind | "footnote";

/** What a block of text is. */
export const KINDS: readonly Kind[] = [...DOC_KINDS, "footnote"];

/** What an atom reads as in the text of a block. */
export const ATOM_LETTER = "\uFFFC";

/** A day, as a date chip holds it. */
export const DAY_PATTERN: RegExp = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/u;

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

/** The attributes by which blocks, rows and cells are found and what is said of them, which are no part of what they are. */
export const NAMES: ReadonlySet<string> = new Set(["id", "column", "spans"]);

/** A whole number of at most six digits. */
const isCount = upTo(999_999);

const ID: AttributeSpec = { default: null, validate: "string|null" };

export const isRecord = (value: unknown): value is Attrs => typeof value === "object" && value !== null && !Array.isArray(value);

/** The suggestion something is part of, who makes it, and what they are called. */
const SUGGESTION: Record<string, AttributeSpec> = {
  s: valid((value) => typeof value === "string" && /^[a-z0-9]{5}$/u.test(value)),
  by: { validate: "string" },
  name: { default: null, validate: "string|null" },
};

/** Marks that others of their kind do not end, and that letters typed at their edges do not get. */
const beside = (attrs: Record<string, AttributeSpec>): MarkSpec => ({ attrs, inclusive: false, excludes: "" });

const SPAN_MARKS: Record<SpanMark, MarkSpec> = {
  link: { attrs: { href: valid((value) => LINK_PATTERN.test(String(value))) }, inclusive: false },
  comment: beside({ thread: { validate: "string" } }),
  ins: beside(SUGGESTION),
  del: beside(SUGGESTION),
};

/** Whether something is attributes that a kind of block has, and no name of one. */
const areAttrs = (value: unknown): boolean => {
  if (!isRecord(value)) return false;
  const type = Object.values(schema.nodes).find(({ spec: { attrs = {} } }) => Object.keys(value).every((name) => !NAMES.has(name) && Object.hasOwn(attrs, name)));
  if (type === undefined) return false;
  type.create({ file: "any", ...value }).check();
  return true;
};

/** What each kind of span says, as marks so that their fields are checked as those are. */
export const spans: Schema<"doc" | "text", SpanName> = new Schema({
  nodes: { doc: {}, text: {} },
  marks: { ...SPAN_MARKS, set: { attrs: { ...SUGGESTION, to: valid(areAttrs) } }, move: { attrs: { ...SUGGESTION, after: { validate: "string" } } } },
});

/** The spans of the marker of a block, a row, a cell or a table. */
const SPANS: AttributeSpec = { default: null, ...valid((value) => value === null || Array.isArray(value)) };

const atom = (attrs: Record<string, AttributeSpec>): NodeSpec => ({ group: "inline", inline: true, atom: true, attrs, leafText: () => ATOM_LETTER });

/** What something looks like, as CSS, or null when nothing says so. */
const LOOK: AttributeSpec = { default: null, validate: "string|null" };

const PLACE: Record<string, AttributeSpec> = {
  id: ID,
  spans: SPANS,
  depth: { default: 0, ...valid(upTo(MAX_DEPTH)) },
};

const TEXT: Record<string, AttributeSpec> = {
  kind: oneOf(KINDS),
  level: oneOf([1, 2, 3, 4, 5, 6]),
  checked: oneOf([false, true]),
  start: { default: null, ...valid((value) => value === null || upTo(MAX_START)(value)) },
  language: { default: "", validate: "string" },
  align: oneOf([null, ...DOC_ALIGNS]),
  look: LOOK,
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
  align: oneOf([null, ...DOC_ALIGNS]),
};

const CELL: Record<string, AttributeSpec> = {
  column: ID,
  spans: SPANS,
  colspan: { default: 1, ...valid(isSpan) },
  rowspan: { default: 1, ...valid(isSpan) },
  align: oneOf([null, "center", "right"]),
  color: oneOf([null, ...DOC_COLORS]),
  width: { default: null, ...valid((value) => value === null || isWidth(value)) },
  header: oneOf([null, true]),
  classes: { default: null, validate: "string|null" },
  look: LOOK,
};

const LOOKS: Record<string, AttributeSpec> = {
  font: oneOf([null, ...DOC_FONTS]),
  headingFont: oneOf([null, ...DOC_FONTS]),
  width: oneOf([null, ...DOC_WIDTHS]),
};

type NodeName = BlockName | TablePart | AtomName | "doc" | "text";

/** The schema of a document, or one that shows it the same. */
export type DocSchema = Schema<NodeName, MarkName>;

/**
 * The ProseMirror schema of a document: a flat list of blocks, valid in any order and at any depth, so that no merge
 * of two edits is ever invalid. The deeper blocks right after an item, a quote or a footnote are in it. The kind of a
 * text is an attribute, so that it can change while the block stays the same: `level` is of a heading, `checked` of a
 * check item, `start` of the first item of a numbered list, `language` of code. A line break is a newline in the text.
 * What is in a line but is no word is an atom, which takes the room of a letter and has no text. An attribute that can
 * be null is null by default. A table has rows of cells of texts, any number of each. Every cell says which column it
 * is in, so that a row and a column that two people add at once can be told to lack a cell. `end` is what is left of a
 * table that someone removed while another person changed it: nothing, until the Store takes it away. A picture shows a
 * file of the page, with words that say what it shows. An embed shows another page, by its link.
 *
 * The words of a slide are of this schema too. Each model says which marks and attributes it has no use for.
 */
export const schema: Schema<NodeName, MarkName | LookMarkName> = new Schema({
  nodes: {
    doc: { content: "block*", attrs: LOOKS },
    textblock: { group: "block", content: "inline*", whitespace: "pre", attrs: { ...PLACE, ...TEXT } },
    divider: { group: "block", attrs: PLACE },
    contents: { group: "block", attrs: PLACE },
    pending: { group: "block", attrs: { ...PLACE, intent: { default: "", validate: "string" } } },
    picture: { group: "block", attrs: { ...PLACE, ...PICTURE } },
    embed: { group: "block", attrs: { ...PLACE, url: valid((value) => typeof value === "string" && PAGE_LINK.test(value)) } },
    table: { group: "block", content: "row*", attrs: { ...PLACE, header: oneOf([true, false]) } },
    row: { content: "cell*", attrs: { id: ID, spans: SPANS } },
    cell: { content: "textblock*", attrs: CELL },
    end: { group: "block" },
    text: { group: "inline" },
    footnote: atom({ note: { validate: "string" } }),
    date: atom({ day: valid((value) => DAY_PATTERN.test(String(value))) }),
    mention: atom({ id: { validate: "string" } }),
    pick: atom({ enum: { validate: "string" }, option: { validate: "string" } }),
    tab: atom({ tab: { validate: "string" } }),
  },
  marks: {
    ...SPAN_MARKS,
    underline: {},
    highlight: COLORED,
    color: COLORED,
    bold: {},
    italic: {},
    strike: {},
    code: {},
    script: { attrs: { position: oneOf(["super", "sub"]) } },
    look: { attrs: { css: { validate: "string" } } },
  },
});
