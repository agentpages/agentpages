import { type Board, type BoardUnsaved, ELEMENTS, type NewThing, type ThingOp } from "@agentpages/board";
import type { HandNow, OverlayMarks } from "@agentpages/parts";
import { Origin } from "./places.js";

class RestHand implements HandNow {
  readonly at = new Origin();
  readonly by = new Origin();
  readonly shift = Boolean(0);
  readonly alt = Boolean(0);
}

/** A hand at rest, for gestures that take no pointer. */
export const START: HandNow = new RestHand();

/** What a gesture has come to. What it writes is shown at once, and written once the person lets go. */
export interface GestureOutcome extends BoardUnsaved {
  marks: Partial<Pick<OverlayMarks, "guides" | "hover" | "marquee" | "outlines">>;
  /** Whether it puts elements elsewhere, which is told to who does not see it. */
  isPlaced?: boolean;
  /** What is selected by it, when that is what it does. */
  selects?: readonly string[];
}

export const NOTHING_DONE: GestureOutcome = { sets: new Map(), adds: { things: [], into: null }, marks: {} };

/** A gesture by what it has come to wherever the pointer is. */
export type Gesture = (now: HandNow) => GestureOutcome;

/** Begins a gesture on a board as it is. Undefined when nothing of what was held is there. */
export type BeginGesture = (board: Board) => Gesture | undefined;

/** The end of a group, or of the whole board. */
export const atEnd = (into?: string): { side: "end"; in: string | undefined } => ({ side: "end", in: into });

/** The op that puts things over all that a group holds, or over the whole board. */
export const adding = (things: readonly NewThing[], into: string | null = null): ThingOp => ({ op: "insert", root: ELEMENTS, things: [...things], at: atEnd(into ?? undefined) });

/** The ops that write an outcome. */
export const opsOf = ({ sets, adds }: GestureOutcome): ThingOp[] => [
  ...[...sets].map(([id, set]): ThingOp => ({ op: "set", root: ELEMENTS, id, set: { ...set } })),
  ...(adds.things.length > 0 ? [adding(adds.things, adds.into)] : []),
];
