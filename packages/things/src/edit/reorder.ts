import type { ThingOp, ThingTarget } from "./ops.js";

/** Where things go in the order that they are painted: one step, or all the way. */
export type OrderStep = "forward" | "back" | "front" | "rear";

/** Some of the things that stand together. */
interface Siblings {
  /** All that stand there, in order. */
  all: readonly string[];
  /** Those that go elsewhere, in order. */
  ids: readonly string[];
  /** What they stand in, if anything. */
  parent: string | undefined;
}

/** The place among what things stand with that is a step from where they are. */
export const steppedTo = (step: OrderStep, { all, ids, parent }: Siblings): ThingTarget => {
  const places = ids.map((id) => all.indexOf(id));
  const beside = step === "forward" ? all.find((id, at) => at > Math.max(...places)) : all.findLast((id, at) => at < Math.min(...places));
  if (step === "front" || (step === "forward" && beside === undefined)) return { side: "end", in: parent };
  return step === "rear" || beside === undefined ? { side: "start", in: parent } : { side: step === "forward" ? "after" : "before", of: beside };
};

/** Moves some of the things that stand together to a place among them, or does nothing when they are there. */
export const reordering = (all: readonly string[], { root, ids, at }: { root: string; ids: readonly string[]; at: ThingTarget }): ThingOp[] => {
  const others = all.filter((id) => !ids.includes(id));
  const place = "of" in at ? others.indexOf(at.of) + (at.side === "after" ? 1 : 0) : { start: 0, end: others.length }[at.side];
  const isThere = others.toSpliced(place, 0, ...ids).every((id, index) => id === all[index]);
  return isThere ? [] : [{ op: "move", root, ids: [...ids], at }];
};
