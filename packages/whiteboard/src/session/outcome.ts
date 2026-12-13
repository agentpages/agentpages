import type { Board, BoardSets, ThingOp } from "@agentpages/board";
import { ELEMENTS } from "@agentpages/board";
import type { HandNow, OverlayMarks } from "@agentpages/parts";

/** What a gesture has come to. */
export interface GestureOutcome {
  /** What it changes of the elements that are there. It is shown at once, and written once the person lets go. */
  sets: BoardSets;
  /** What else it writes. */
  ops: readonly ThingOp[];
  marks: Partial<Pick<OverlayMarks, "guides" | "marquee">>;
  /** What is selected by it, when that is what it does. */
  selects?: readonly string[];
}

export const NOTHING_DONE: GestureOutcome = { sets: new Map(), ops: [], marks: {} };

/** A gesture by what it has come to wherever the pointer is. */
export type Gesture = (now: HandNow) => GestureOutcome;

/** Begins a gesture on a board as it is. Undefined when nothing of what was held is there. */
export type BeginGesture = (board: Board) => Gesture | undefined;

/** The ops that write an outcome. */
export const opsOf = ({ sets, ops }: GestureOutcome): ThingOp[] => [...[...sets].map(([id, set]): ThingOp => ({ op: "set", root: ELEMENTS, id, set: { ...set } })), ...ops];
