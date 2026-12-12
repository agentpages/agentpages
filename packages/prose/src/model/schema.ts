import { DOC_ALIGNS, DOC_COLORS, DOC_FONTS, DOC_KINDS, DOC_WIDTHS, type DocKind } from "@agentpages/protocol";
import { type AttributeSpec, type NodeSpec, Schema } from "prosemirror-model";

export type BlockName = "textblock" | "divider" | "contents" | "pending";

export type MarkName = "link" | "underline" | "highlight" | "color" | "bold" | "italic" | "strike" | "code";

/** The marks that stay with their letters whatever others write. The rest are attributes of letters in a Yjs text. */
export const SPAN_NAMES = ["link"] as const;

export type SpanName = (typeof SPAN_NAMES)[number];

/** What stands in a line for itself and is no word. `footnote` is the number of one, and `note` the id of its block. */
export type AtomName = "footnote";

export type Kind = DocKind | "footnote";

/** What a block of text is. */
export const KINDS: readonly Kind[] = [...DOC_KINDS, "footnote"];

/** What an atom reads as in the text of a block. */
export const ATOM_LETTER = "\uFFFC";

/** What a link may point to. Any other address, `javascript:` above all, is not a link. */
export const LINK_PATTERN: RegExp = /^(?:https?:\/\/|mailto:|#)\S+$/iu;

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

const atom = (attrs: Record<string, AttributeSpec>): NodeSpec => ({ group: "inline", inline: true, atom: true, attrs, leafText: () => ATOM_LETTER });

const PLACE: Record<string, AttributeSpec> = {
  id: { default: null, validate: "string|null" },
  depth: { default: 0, ...valid(upTo(MAX_DEPTH)) },
};

const TEXT: Record<string, AttributeSpec> = {
  kind: oneOf(KINDS),
  level: oneOf([1, 2, 3, 4, 5, 6]),
  checked: oneOf([false, true]),
  start: { default: null, ...valid((value) => value === null || upTo(MAX_START)(value)) },
  language: { default: "", validate: "string" },
  align: oneOf([null, ...DOC_ALIGNS]),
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
 * check item, `start` of the first item of a numbered list, `language` of code. A line break is a newline in the text.
 * What is in a line but is no word is an atom, which takes the room of a letter and has no text. An attribute that can
 * be null is null by default.
 */
export const schema: Schema<BlockName | AtomName | "doc" | "text", MarkName> = new Schema({
  nodes: {
    doc: { content: "block*", attrs: LOOKS },
    textblock: { group: "block", content: "inline*", whitespace: "pre", attrs: { ...PLACE, ...TEXT } },
    divider: { group: "block", attrs: PLACE },
    contents: { group: "block", attrs: PLACE },
    pending: { group: "block", attrs: { ...PLACE, intent: { default: "", validate: "string" } } },
    text: { group: "inline" },
    footnote: atom({ note: { validate: "string" } }),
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
  },
});
