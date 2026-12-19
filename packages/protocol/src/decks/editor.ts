import type { LiveDocument, LiveVerdict } from "../live/model.js";
import type { DeckOp, DeckView } from "./types.js";

/** A deck as a Store keeps it. */
export interface HeldDeck {
  /** What its slides share. */
  deck: LiveDocument;
  /** Each slide that is or was in it, by its id. */
  slides: ReadonlyMap<string, LiveDocument>;
  /** What the elements say and the notes of the slides: the documents of `WORDS`. */
  words: ReadonlyMap<string, LiveDocument>;
  /** What else the elements hold: the documents of `DATA`. */
  data: ReadonlyMap<string, Record<string, unknown>>;
  /** The ids of the files of its page. */
  files: ReadonlySet<string>;
}

/** What an edit of a deck does to one document: an edit in the form of its model, or data in its place. */
export type DeckWrite = { op: "edit"; collection: string; id: string; edit: unknown } | { op: "put"; collection: string; id: string; data: Record<string, unknown> };

export interface DeckEdited {
  /** At most one for each document. */
  writes: DeckWrite[];
  /** What is new, changed or gone. */
  text: string;
  notices: string[];
  /** The slides that look different now, in their order. */
  slides: string[];
}

/** A view of one deck. `since` is of two: it is what `changes` says. */
export type DeckShown = Exclude<DeckView, { kind: "since" }>;

/** What a Store asks of whoever knows what a deck holds. It keeps nothing between two calls, and changes nothing it is given. */
export interface DeckEditor {
  /** What some ops do to a deck, all of them or none. */
  edit(held: HeldDeck, ops: readonly DeckOp[]): LiveVerdict<DeckEdited>;
  read(held: HeldDeck, view: DeckShown): LiveVerdict<string>;
  /** What is new, changed or gone in a deck since it was another. */
  changes(decks: { was: HeldDeck; now: HeldDeck }): string;
}
