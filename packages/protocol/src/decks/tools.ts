import type { DeckOp, DeckView } from "./types.js";

export interface DeckEditParams {
  opId: string;
  pageId: string;
  ops: DeckOp[];
}

export interface DeckEditResult {
  /** The commit the edit is, in the log of the page. */
  seq: number;
  /** A line for each slide and element that is new, changed or gone. */
  text: string;
  notices: string[];
  /** What looks wrong on the slides that the edit made or changed, or why nobody looked. Absent when nothing does. */
  layout?: string;
}

export interface DeckReadParams {
  pageId: string;
  view: DeckView;
}

export interface DeckReadResult {
  /** The last commit that was read. */
  seq: number;
  text: string;
}

export interface DeckTools {
  deck_edit: { params: DeckEditParams; result: DeckEditResult };
  deck_read: { params: DeckReadParams; result: DeckReadResult };
}
