/** What something goes beside or into: the deck, a slide or an element. */
export type DeckPlace = { deck: true } | { slide: string } | { element: string };

export type DeckSide = "before" | "after" | "start" | "end";

/** Slides or elements, by their ids. */
export type DeckThings = { slide: string } | { slides: string[] } | { element: string } | { elements: string[] };

/** Every element of the deck that has all of these. */
export type DeckWhere = { where: { kind?: string; class?: string; slide?: string; section?: string } };

/** What has properties to set. */
export type DeckSettable = DeckThings | DeckWhere | { deck: true } | { theme: true };

/** One slide or one element that is written anew. */
export type DeckWritten = { slide: string } | { element: string };

export type DeckContent = { html: string };

/** One edit of a deck. A property that is set to null goes. */
export type DeckOp =
  | { op: "insert"; at: DeckPlace; side: DeckSide; content: DeckContent }
  | { op: "replace"; target: DeckWritten; content: DeckContent; ifHash?: string | string[]; force?: boolean }
  | { op: "delete"; target: DeckThings; ifHash?: string | string[]; force?: boolean }
  | { op: "move"; target: DeckThings; to: DeckPlace; side: DeckSide }
  | { op: "copy"; target: DeckThings; to: DeckPlace; side: DeckSide }
  | { op: "set"; target: DeckSettable; style?: Record<string, string | null>; attrs?: Record<string, unknown> };

/** What to read: every slide in a line, one slide, one element, where some words are, what changed after a commit, or what the slides share. */
export type DeckView =
  | { kind: "outline" }
  | { kind: "slide"; id: string }
  | { kind: "element"; id: string }
  | { kind: "search"; text: string }
  | { kind: "since"; seq: number }
  | { kind: "theme" };
