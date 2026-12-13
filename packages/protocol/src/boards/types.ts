import type { BOARD_HEADS, BOARD_SHAPES, BOARD_STROKE_STYLES, BOARD_STROKE_WIDTHS, BOARD_TEXT_ALIGNS, BOARD_TEXT_SIZES, BoardColor, BoardFill, BoardKind } from "./values.js";

/** A place on a board, in board units. `y` grows downwards. */
export type BoardPoint = { x: number; y: number };

/** The top left corner of a part of a board, and its width and height. */
export type BoardBox = { x: number; y: number; w: number; h: number };

/** What an agent may say of an element beside its place. Which of them it has depends on its kind. */
export interface BoardProperties {
  size?: [number, number];
  shape?: (typeof BOARD_SHAPES)[number];
  fill?: BoardFill;
  color?: BoardColor;
  "stroke-width"?: (typeof BOARD_STROKE_WIDTHS)[number];
  "stroke-style"?: (typeof BOARD_STROKE_STYLES)[number];
  text?: string;
  "text-size"?: (typeof BOARD_TEXT_SIZES)[number];
  "text-align"?: (typeof BOARD_TEXT_ALIGNS)[number];
  /** The id of an element, or a point. */
  from?: string | BoardPoint;
  to?: string | BoardPoint;
  /** The ends of a line that have an arrow head. `end` where nothing is written. */
  head?: (typeof BOARD_HEADS)[number];
  points?: string;
  file?: string;
  alt?: string;
}

/** An element to be made, with what it holds. Without an `id` it gets one. */
export type NewBoardElement = { id?: string; kind: BoardKind; at?: [number, number]; holds?: NewBoardElement[] } & BoardProperties;

/** Elements by their ids, or every element that has all that `where` names. */
export type BoardTarget = { element: string } | { elements: string[] } | { where: { kind?: BoardKind; fill?: BoardFill; in?: string; text?: string } };

/** Where things go: a point, beside an element, or where there is room. */
export type BoardSpot = { x: number; y: number } | { beside: string; side: "right" | "left" | "below" | "above"; gap?: number } | { free: true };

/** How elements are laid out, once. Nothing of it is stored. */
export type BoardArrange =
  | { as: "row" | "column"; gap?: number }
  | { as: "grid"; columns?: number; gap?: number }
  | { as: "flow"; direction?: "right" | "down"; gap?: number }
  | { as: "tidy" };

export type BoardOp =
  | { op: "insert"; elements: NewBoardElement[]; at?: BoardSpot; arrange?: BoardArrange; in?: string }
  | { op: "set"; target: BoardTarget; set: BoardProperties }
  | { op: "place"; target: BoardTarget; at: BoardSpot; arrange?: BoardArrange }
  | { op: "move"; target: BoardTarget; to: { element: string } | { board: true }; side: "before" | "after" | "start" | "end" }
  | { op: "copy"; target: BoardTarget; at?: BoardSpot }
  | { op: "delete"; target: BoardTarget; ifHash?: string | string[]; force?: boolean };

/** What to read: every element in a line, one element, what touches a box, where some words are, or what changed after a commit. */
export type BoardView =
  | { kind: "board" }
  | { kind: "element"; id: string }
  | { kind: "region"; box: BoardBox }
  | { kind: "search"; text: string }
  | { kind: "since"; seq: number };

/** Something about what an edit touched that its agent may want to mend. */
export type BoardFinding =
  | { finding: "overlap"; elements: [string, string]; boxes: [BoardBox, BoardBox] }
  | { finding: "text_overflow"; element: string; size: [number, number] }
  | { finding: "line_crosses"; line: string; element: string }
  | { finding: "far"; element: string };

/** The first findings of an edit, and how many more there are. */
export interface BoardFindings {
  shown: BoardFinding[];
  more: number;
}
