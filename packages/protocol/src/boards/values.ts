/** The model of a board, and the collection of its one document, `MAIN`. */
export const BOARD = "board";

export const BOARD_KINDS = ["sticky", "text", "shape", "line", "pen", "picture", "group"] as const;

export type BoardKind = (typeof BOARD_KINDS)[number];

export const BOARD_COLORS = ["black", "gray", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"] as const;

/** A name of the palette. The view says what it looks like. */
export type BoardColor = (typeof BOARD_COLORS)[number];

/** What an element is filled with. */
export type BoardFill = BoardColor | "none";

export const BOARD_FILLS: readonly BoardFill[] = ["none", ...BOARD_COLORS];

export const BOARD_SHAPES = ["rect", "ellipse", "diamond"] as const;

export const BOARD_HEADS = ["none", "end", "both"] as const;

export const BOARD_STROKE_WIDTHS = ["thin", "medium", "thick"] as const;

export const BOARD_STROKE_STYLES = ["solid", "dashed", "dotted"] as const;

export const BOARD_TEXT_SIZES = ["s", "m", "l", "xl"] as const;

export const BOARD_TEXT_ALIGNS = ["left", "center", "right"] as const;

/** A coordinate is a whole number of board units, at most so far from 0 on either side. */
export const MOST_COORDINATE = 1_000_000;

/** How many ops an edit of a board may have. */
export const MOST_BOARD_OPS = 100;

/** The longest side of an element, in board units. The shortest is 1. */
export const MOST_SIDE = 20_000;

/** The most characters an element says. */
export const MOST_BOARD_TEXT = 4000;

/** What an element says: at most `MOST_BOARD_TEXT` characters. */
export const BOARD_TEXT_PATTERN: RegExp = new RegExp(`^[\\s\\S]{0,${String(MOST_BOARD_TEXT)}}$`, "u");

/** The steps of a pen stroke: 1 to 2,000 pairs `dx,dy` of whole numbers with a space between. */
export const BOARD_POINTS_PATTERN: RegExp = /^(?:0|-?[1-9]\d{0,6}),(?:0|-?[1-9]\d{0,6})(?: (?:0|-?[1-9]\d{0,6}),(?:0|-?[1-9]\d{0,6})){0,1999}$/u;
