import { BOARD_KINDS, type BoardKind } from "@agentpages/protocol";
import { heldOf } from "./rules.js";
import type { BoardElement, BoardLine, BoardPen, BoardPicture, BoardShape, BoardSticky, BoardText } from "./types.js";

type Own<E extends BoardElement> = Omit<E, "id" | "kind">;

/** What an element is wherever nothing is written. What is not among this has to be. */
export interface Unwritten {
  sticky: Own<BoardSticky>;
  text: Own<BoardText>;
  shape: Own<BoardShape>;
  line: Omit<Own<BoardLine>, "from" | "to">;
  pen: Omit<Own<BoardPen>, "points">;
  picture: Omit<Own<BoardPicture>, "file">;
}

export const UNWRITTEN: Readonly<Unwritten> = {
  sticky: { at: [0, 0], size: [200, 200], fill: "yellow", text: "", "text-size": "m", "text-align": "center" },
  text: { at: [0, 0], size: [240, 50], color: "black", text: "", "text-size": "m", "text-align": "left" },
  shape: { shape: "rect", at: [0, 0], size: [160, 80], fill: "none", color: "black", "stroke-width": "medium", "stroke-style": "solid", text: "", "text-size": "m", "text-align": "center" },
  line: { head: "none", color: "black", "stroke-width": "medium", "stroke-style": "solid", text: "" },
  pen: { at: [0, 0], color: "black", "stroke-width": "medium" },
  picture: { at: [0, 0], size: [320, 240], alt: "" },
};

type Held = ReadonlyMap<string, unknown>;

const lineOf = (id: string, held: Held): BoardLine | undefined => {
  const { from, to, ...others } = heldOf("line", held);
  return from === undefined || to === undefined ? undefined : { id, kind: "line", ...UNWRITTEN.line, ...others, from, to };
};

const penOf = (id: string, held: Held): BoardPen | undefined => {
  const { points, ...others } = heldOf("pen", held);
  return points === undefined ? undefined : { id, kind: "pen", ...UNWRITTEN.pen, ...others, points };
};

const pictureOf = (id: string, held: Held): BoardPicture | undefined => {
  const { file, ...others } = heldOf("picture", held);
  return file === undefined ? undefined : { id, kind: "picture", ...UNWRITTEN.picture, ...others, file };
};

const READ: Readonly<Record<BoardKind, (id: string, held: Held) => BoardElement | undefined>> = {
  sticky: (id, held) => ({ id, kind: "sticky", ...UNWRITTEN.sticky, ...heldOf("sticky", held) }),
  text: (id, held) => ({ id, kind: "text", ...UNWRITTEN.text, ...heldOf("text", held) }),
  shape: (id, held) => ({ id, kind: "shape", ...UNWRITTEN.shape, ...heldOf("shape", held) }),
  line: lineOf,
  pen: penOf,
  picture: pictureOf,
  group: (id) => ({ id, kind: "group" }),
};

/** An element as its document holds it. None for a line without its two ends, a pen stroke without points, and a picture without a file. */
export const elementOf = ({ id, kind, properties }: { id: string; kind: string; properties: Held }): BoardElement | undefined => {
  const known = BOARD_KINDS.find((one) => one === kind);
  return known && READ[known](id, properties);
};
