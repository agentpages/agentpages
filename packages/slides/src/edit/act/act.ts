import type { Style, ThingOp, ThingTarget } from "@agentpages/deck";
import type { Point } from "../../arrange/geometry/area.js";
import type { OverlayMarks } from "../../arrange/overlay/overlay.js";

/** Where a pointer is on the slide, how far it came, and what is held with it. */
export interface HandNow {
  at: Point;
  by: Point;
  shift: boolean;
  alt: boolean;
}

/** How an element looks while a person has hold of it: its look to be, and how far it is lifted out of its place. */
export type Lifted = Style & { translate?: string };

/** What a drag has come to. */
export interface ActNow {
  looks: ReadonlyMap<string, Lifted>;
  marks: Partial<Pick<OverlayMarks, "guides" | "marquee" | "slots">>;
  /** What dropping it does. */
  ops: () => readonly ThingOp[];
  /** What is selected by it, when that is what it does. */
  selects?: readonly string[];
}

/** What has come to nothing. */
export const NOTHING_DONE: ActNow = { looks: new Map(), marks: {}, ops: () => [] };

/** A drag by what it does for each place of the pointer. */
export type HandAct = (now: HandNow) => ActNow;

export const ELEMENTS = "elements";

/** An op that sets some properties of an element. */
export const setOp = (id: string, set: Record<string, unknown>): ThingOp => ({ op: "set", root: ELEMENTS, id, set });

/** An op that moves elements, which keep their order. */
export const moveOp = (ids: readonly string[], at: ThingTarget): ThingOp => ({ op: "move", root: ELEMENTS, ids: [...ids], at });

/** The ops that give elements the looks that a drag showed. */
export const looksOps = (looks: ReadonlyMap<string, Style>): ThingOp[] => [...looks].filter(([, look]) => Object.keys(look).length > 0).map(([id, look]) => setOp(id, look));
