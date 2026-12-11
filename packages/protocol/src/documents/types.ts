import type { DOC_ALIGNS, DOC_COLORS, DOC_FONTS, DOC_KINDS, DOC_WIDTHS } from "./values.js";

/** Quoted words of one block. `within` is a block to look for them in. */
export interface DocQuote {
  find: string;
  nth?: number;
  within?: string;
}

/** Whole blocks, by their ids. */
export interface DocBlocks {
  blocks: string[];
}

/** What an op is about: quoted words, whole blocks, or the document. */
export type DocTarget = DocQuote | DocBlocks | { root: true };

/** Where, beside or in a target. */
export type DocSide = "before" | "after" | "start" | "end";

/** What an op writes. Markdown is read. Text is taken as it is. */
export type DocContent = { markdown: string } | { text: string };

export interface DocGuard {
  ifHash?: string | string[];
  force?: boolean;
}

export type DocKind = (typeof DOC_KINDS)[number];

export type DocColor = (typeof DOC_COLORS)[number];

export type DocFont = (typeof DOC_FONTS)[number];

/** What a block is, whatever its words are. */
export interface DocAttrs {
  kind?: DocKind;
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  checked?: boolean;
  start?: number;
  language?: string;
  align?: (typeof DOC_ALIGNS)[number];
}

/** How a whole document looks. */
export interface DocLook {
  font?: DocFont;
  headingFont?: DocFont;
  width?: (typeof DOC_WIDTHS)[number];
}

/** The styles of words: one that is on, or `false` for one that goes. */
export interface DocStyles {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  highlight?: DocColor | false;
  color?: DocColor | false;
  link?: string | false;
}

export type DocOp =
  | { op: "insert"; at: DocTarget; side: DocSide; content: DocContent }
  | ({ op: "replace"; target: DocTarget; content: DocContent } & DocGuard)
  | ({ op: "delete"; target: DocTarget } & DocGuard)
  | { op: "move"; target: DocBlocks; at: DocTarget; side: DocSide }
  | ({ op: "set"; target: DocTarget } & DocAttrs & DocLook)
  | ({ op: "format"; target: DocTarget } & DocStyles)
  | { op: "split"; target: DocQuote }
  | { op: "join"; target: DocBlocks };

/** What to read: every block in a line, everything, one block with what it holds or its section, or where some words are. */
export type DocView = { kind: "outline" } | { kind: "document" } | { kind: "block"; id: string } | { kind: "search"; text: string };
