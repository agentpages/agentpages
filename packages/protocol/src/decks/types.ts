/** What something goes beside or into: the deck, a section of it, a slide or an element. */
export type DeckPlace = { deck: true } | { section: string } | { slide: string } | { element: string };

export type DeckSide = "before" | "after" | "start" | "end";

/** Slides or elements, by their ids, or a section. */
export type DeckThings = { section: string } | { slide: string } | { slides: string[] } | { element: string } | { elements: string[] };

/** Every element of the deck that has all of these. */
export type DeckWhere = { where: { kind?: string; class?: string; slide?: string; section?: string } };

/** Quoted words of one text, one item, one cell or one paragraph of notes. `within` is a slide or an element to look for them in. */
export interface DeckQuote {
  find: string;
  nth?: number;
  within?: string;
}

/** An element, or with `row` or `col` a row, a column or a cell of the table that it is, from 1. */
export interface DeckCells {
  element: string;
  row?: number;
  col?: number;
}

/** What has properties to set. */
export type DeckSettable = DeckThings | DeckCells | DeckQuote | DeckWhere | { deck: true } | { theme: true };

/** What is written anew: a slide, an element, a cell or quoted words. */
export type DeckWritten = { slide: string } | DeckCells | DeckQuote;

/** What has words to style. */
export type DeckWorded = DeckQuote | DeckCells | { elements: string[] };

/** What an op writes. HTML is read. Text is taken as it is. */
export type DeckContent = { html: string } | { text: string };

/** A slide from a layout. `words` is what goes in each element of the layout that has a name, as HTML. */
export interface DeckFill {
  layout: string;
  words?: Record<string, string>;
  /** As HTML. */
  notes?: string;
  id?: string;
}

/** What an insert brings: HTML, slides from layouts, or a section with the slides that go in it. */
export type DeckInserted = DeckContent | { slides: DeckFill[] } | { section: { title: string; slides?: string[]; id?: string } };

/** One edit of a deck. A property that is set to null goes, and so does a style of words that is `false`. */
export type DeckOp =
  | { op: "insert"; at: DeckPlace | DeckCells | DeckQuote; side: DeckSide; content: DeckInserted }
  | { op: "replace"; target: DeckWritten; content: DeckContent; ifHash?: string | string[]; force?: boolean }
  | { op: "delete"; target: DeckThings | DeckCells | DeckQuote; ifHash?: string | string[]; force?: boolean }
  | { op: "move"; target: DeckThings; to: DeckPlace; side: DeckSide }
  | { op: "copy"; target: DeckThings; to: DeckPlace; side: DeckSide }
  | { op: "set"; target: DeckSettable; style?: Record<string, string | null>; attrs?: Record<string, unknown> }
  | { op: "format"; target: DeckWorded; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; code?: boolean; highlight?: string | false; color?: string | false; link?: string | false };

/** What to read: every slide in a line, one slide, one element, where some words are, what changed after a commit, or what the slides share. */
export type DeckView =
  | { kind: "outline" }
  | { kind: "slide"; id: string }
  | { kind: "element"; id: string }
  | { kind: "search"; text: string }
  | { kind: "since"; seq: number }
  | { kind: "theme" };
