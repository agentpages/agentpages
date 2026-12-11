import { type AttributeSpec, Schema } from "prosemirror-model";
import { SPLIT_PATTERN } from "./split.js";

export type BlockName = "textblock" | "divider" | "pending";

export type MarkName = "link" | "bold" | "italic" | "strike" | "code";

/** What a block of text is. */
export const KINDS = ["paragraph", "heading", "bullet", "ordered", "check", "quote", "code"] as const;

export type Kind = (typeof KINDS)[number];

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

const upTo =
  (most: number) =>
  (value: unknown): boolean =>
    Number.isInteger(value) && Number(value) >= 0 && Number(value) <= most;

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
  split: { default: null, ...valid((value) => value === null || (typeof value === "string" && SPLIT_PATTERN.test(value))) },
};

/**
 * The ProseMirror schema of a document: a flat list of blocks, valid in any order and at any depth, so that no merge
 * of two edits is ever invalid. The deeper blocks right after an item or a quote are in it. The kind of a text is an
 * attribute, so that it can change while the block stays the same: `level` is of a heading, `checked` of a check
 * item, `start` of the first item of a numbered list, `language` of code. `split` says where the letters of a block
 * came from, when an editor moved them there. A line break is a newline in the text. An attribute that can be null is
 * null by default.
 */
export const schema: Schema<BlockName | "doc" | "text", MarkName> = new Schema({
  nodes: {
    doc: { content: "block*" },
    textblock: { group: "block", content: "inline*", whitespace: "pre", attrs: { ...PLACE, ...TEXT } },
    divider: { group: "block", attrs: PLACE },
    pending: { group: "block", attrs: { ...PLACE, intent: { default: "", validate: "string" } } },
    text: { group: "inline" },
  },
  marks: { link: { attrs: { href: valid((value) => LINK_PATTERN.test(String(value))) }, inclusive: false }, bold: {}, italic: {}, strike: {}, code: {} },
});
