import { type Board, type BoardUnsaved, ELEMENTS, type NewThing, type ThingOp } from "@agentpages/board";
import type { HandNow, OverlayMarks } from "@agentpages/parts";

/** What a gesture has come to. What it writes is shown at once, and written once the person lets go. */
export interface GestureOutcome extends BoardUnsaved {
  marks: Partial<Pick<OverlayMarks, "guides" | "hover" | "marquee" | "outlines">>;
  /** What is selected by it, when that is what it does. */
  selects?: readonly string[];
}

export const NOTHING_DONE: GestureOutcome = { sets: new Map(), adds: [], marks: {} };

/** A gesture by what it has come to wherever the pointer is. */
export type Gesture = (now: HandNow) => GestureOutcome;

/** Begins a gesture on a board as it is. Undefined when nothing of what was held is there. */
export type BeginGesture = (board: Board) => Gesture | undefined;

/** The op that puts things on top of all others. */
export const adding = (things: readonly NewThing[]): ThingOp => ({ op: "insert", root: ELEMENTS, things: [...things], at: { side: "end" } });

/** The ops that write an outcome. */
export const opsOf = ({ sets, adds }: GestureOutcome): ThingOp[] => [
  ...[...sets].map(([id, set]): ThingOp => ({ op: "set", root: ELEMENTS, id, set: { ...set } })),
  ...(adds.length > 0 ? [adding(adds)] : []),
];
