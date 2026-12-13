import type { BoardFindings, BoardOp, BoardView } from "./types.js";

export interface BoardEditParams {
  opId: string;
  pageId: string;
  ops: BoardOp[];
}

/** What the model `BOARD` answers to an edit. */
export interface BoardEdited {
  /** A line for each element that the edit made or placed. */
  text: string;
  notices: string[];
  findings: BoardFindings;
}

export interface BoardEditResult extends BoardEdited {
  /** The commit the edit is, in the log of the page. */
  seq: number;
}

export interface BoardReadParams {
  pageId: string;
  view: BoardView;
}

export interface BoardReadResult {
  /** The last commit that was read. */
  seq: number;
  text: string;
}

export interface BoardTools {
  board_edit: { params: BoardEditParams; result: BoardEditResult };
  board_read: { params: BoardReadParams; result: BoardReadResult };
}

/** The form of an edit of the model `BOARD`: the ops, and the ids of the files of the page, which a picture may name. */
export interface BoardAsk {
  ops: BoardOp[];
  files: string[];
}

/** The form of a view of the model `BOARD`. In place of a `seq`, `was` is the parts of the document as that commit left it. */
export type BoardLook = Exclude<BoardView, { kind: "since" }> | { kind: "since"; was: Uint8Array[] };
