import { bindableAt, type Board, type BoardEnd } from "@agentpages/board";
import type { HandNow, Point } from "@agentpages/parts";
import { type BeginGesture, type GestureOutcome, NOTHING_DONE } from "../session/outcome.js";
import { areaOf, boxAroundAll } from "../session/places.js";
import type { LineTool } from "./tools.js";

/** How near an element an end binds to it, in px of the screen. */
const NEAR = 10;

/** The ways that a line goes with Shift, in a full turn. */
const WAYS = 24;

interface Reached {
  end: BoardEnd;
  marks: GestureOutcome["marks"];
}

/** What an end of a line is at where a person puts it: an element, or else a point of the board. */
const reachedAt = (board: Board, { at, scale }: { at: Point; scale: number }): Reached => {
  const element = bindableAt(board.elements.values(), { at, near: NEAR / scale });
  if (element === undefined) return { end: { x: Math.round(at.x), y: Math.round(at.y) }, marks: {} };
  const box = boxAroundAll(board, [element]);
  return { end: { element: element.id }, marks: { hover: box === undefined ? [] : [{ ...areaOf(box), angle: 0 }] } };
};

const freeAt = ({ x, y }: Point): Reached => ({ end: { x: Math.round(x), y: Math.round(y) }, marks: {} });

/** The point as far from another one, on the nearest of the ways that a line goes with Shift. */
const levelled = (from: Point, { x, y }: Point): Point => {
  const way = (Math.round((Math.atan2(y - from.y, x - from.x) * WAYS) / (2 * Math.PI)) * 2 * Math.PI) / WAYS;
  const length = Math.hypot(x - from.x, y - from.y);
  return { x: from.x + Math.cos(way) * length, y: from.y + Math.sin(way) * length };
};

/** Where an end goes with the pointer. With Alt it binds to nothing. */
const followed = (board: Board, { now: { at, shift, alt }, from, scale }: { now: HandNow; from: Point; scale: number }): Reached => {
  if (shift) return freeAt(levelled(from, at));
  return alt ? freeAt(at) : reachedAt(board, { at, scale });
};

const isLoop = (one: BoardEnd, other: BoardEnd): boolean => "element" in one && "element" in other && one.element === other.element;

interface LineStart {
  id: string;
  from: Point;
  scale: number;
}

/** Draws a line from where the pointer was pressed to where it goes. Between an element and itself there is none. */
export const lining = (tool: LineTool, { id, from, scale }: LineStart): BeginGesture => (board) => {
  const start = reachedAt(board, { at: from, scale });
  return (now) => {
    const { end, marks } = followed(board, { now, from, scale });
    if (isLoop(start.end, end)) return { ...NOTHING_DONE, marks };
    return { ...NOTHING_DONE, adds: { things: [{ id, kind: "line", set: { from: start.end, to: end, head: tool === "arrow" ? "end" : "none" } }], into: null }, marks };
  };
};

/** Takes an end of a line elsewhere. */
export const rebinding = (id: string, { end, other, scale }: { end: "from" | "to"; other: Point; scale: number }): BeginGesture => (board) => {
  const line = board.elements.get(id);
  const kept = line?.kind === "line" ? line[end === "from" ? "to" : "from"] : undefined;
  return kept && ((now) => {
    const reached = followed(board, { now, from: other, scale });
    return isLoop(kept, reached.end) ? { ...NOTHING_DONE, marks: reached.marks } : { ...NOTHING_DONE, sets: new Map([[id, { [end]: reached.end }]]), marks: reached.marks };
  });
};
