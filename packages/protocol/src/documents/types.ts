import type { DOC_FORMATS } from "./tools.js";
import type { DOC_ALIGNS, DOC_COLORS, DOC_FONTS, DOC_KINDS, DOC_WIDTHS } from "./values.js";

/** Quoted words of one block. `within` is a block to look for them in, and `all` takes every place they are. */
export interface DocQuote {
  find: string;
  nth?: number;
  all?: true;
  within?: string;
}

/** Whole blocks, by their ids. */
export interface DocBlocks {
  blocks: string[];
}

/** Whole blocks, or with `row` or `col` a row, a column or a cell of the table that is the one block, from 1. */
export interface DocPlaces extends DocBlocks {
  row?: number;
  col?: number;
}

/** What an op is about: quoted words, whole blocks, cells, or the document. */
export type DocTarget = DocQuote | DocPlaces | { root: true };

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

/** What cells are, whatever their words are, beside their `align`. */
export interface DocCellAttrs {
  color?: DocColor | false;
  /** Whether the first row is a header. */
  header?: boolean;
  colspan?: number;
  rowspan?: number;
}

/** What a picture says: what it shows, for those who cannot see it, and the words under it. Its `width` and `align` are those of `set`. */
export interface DocPictureAttrs {
  alt?: string;
  caption?: string;
}

/** How a whole document looks. */
export interface DocLook {
  font?: DocFont;
  headingFont?: DocFont;
  /** Of the document, or of a column or a picture in pixels. */
  width?: (typeof DOC_WIDTHS)[number] | number;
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
  | { op: "split"; target: DocQuote }
  | { op: "join"; target: DocBlocks }
  | { op: "move"; target: DocBlocks; at: DocTarget; side: DocSide }
  | ({ op: "replace"; target: DocTarget; content: DocContent } & DocGuard)
  | ({ op: "delete"; target: DocTarget } & DocGuard)
  | ({ op: "set"; target: DocTarget } & DocAttrs & DocCellAttrs & DocPictureAttrs & DocLook)
  | ({ op: "format"; target: DocTarget } & DocStyles);

/**
 * What to read: every block in a line, everything, one block with what it holds or its section, where some words are,
 * the blocks that changed since a revision, or the tabs of the document.
 */
export type DocView =
  | { kind: "outline" }
  | { kind: "document" }
  | { kind: "block"; id: string }
  | { kind: "search"; text: string }
  | { kind: "since"; revision: number }
  | { kind: "tabs" };

/** A tab of a document, in the order of its tabs. */
export interface DocTab {
  id: string;
  name: string;
  /** The tab it is under. */
  parent?: string;
}

/** One choice of a dropdown. */
export interface DocOption {
  id: string;
  name: string;
  color?: DocColor;
}

/** A list of choices that every dropdown of it shares. */
export interface DocEnum {
  id: string;
  name: string;
  options: DocOption[];
}

/** Someone a chip can name. */
export interface DocPerson {
  id: string;
  name: string;
}

/** What the chips of a document point to, which lives beside its text: tabs, lists of choices and people. */
export interface DocNames {
  tabs: DocTab[];
  enums: DocEnum[];
  people: DocPerson[];
  /** The id of the person on whose behalf the agent writes, which `:mention[me]` names. */
  me: string;
}

/** What the model `PROSE` edits: an agent's ops, and the names that they may use. */
export interface DocEditing {
  ops: DocOp[];
  names: DocNames;
}

/** What the model `PROSE` makes a file of a tab in: a key of `DOC_EXPORTS`, with the names its chips show. */
export interface DocExporting {
  format: (typeof DOC_FORMATS)[number];
  names: DocNames;
  /** When the text last changed, which is the time that a Word file tells. */
  at: string;
}

/** What the model `PROSE` reads. `since` is the document as the revision of a `since` view left it, and only for one. */
export interface DocReading {
  view: DocView;
  names: DocNames;
  since?: readonly Uint8Array[];
}
