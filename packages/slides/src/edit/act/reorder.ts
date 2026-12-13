import type { ThingOp, ThingTarget } from "@agentpages/deck";
import { moveOp } from "./act.js";

/** Moves some of the things that stand together to a place among them, or does nothing when they are there. */
export const reorderOps = (all: readonly string[], { ids, at }: { ids: readonly string[]; at: ThingTarget }): ThingOp[] => {
  const others = all.filter((id) => !ids.includes(id));
  const place = "of" in at ? others.indexOf(at.of) + (at.side === "after" ? 1 : 0) : { start: 0, end: others.length }[at.side];
  const isThere = others.toSpliced(place, 0, ...ids).every((id, index) => id === all[index]);
  return isThere ? [] : [moveOp(ids, at)];
};
