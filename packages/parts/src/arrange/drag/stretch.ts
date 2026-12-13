import { plus } from "../geometry/area.js";
import type { TurnedArea } from "../geometry/turn.js";
import type { HandNow } from "../gesture/hand.js";
import { type HandleName, REACHES } from "../resize/handles.js";
import { resized } from "../resize/resize.js";
import type { Levels } from "../snap/levels.js";
import type { GuideLine, SnapParts } from "../snap/snap.js";

const partsOf = (handle: HandleName): SnapParts => {
  const { x, y } = REACHES[handle];
  return { x: [(x + 1) / 2].filter(() => x !== 0), y: [(y + 1) / 2].filter(() => y !== 0) };
};

/** What a drag of a handle makes of a box, and the guides it is then on. With Shift it keeps its ratio, and without Alt it goes to what is near. */
export const stretched = (area: TurnedArea, { handle, now: { by, shift, alt }, levels }: { handle: HandleName; now: HandNow; levels: Levels }): { to: TurnedArea; guides: GuideLine[] } => {
  if (alt || shift || area.angle !== 0) return { to: resized(area, { handle, by, keepsRatio: shift }), guides: [] };
  const parts = partsOf(handle);
  const pull = levels.pull(resized(area, { handle, by, keepsRatio: false }), parts);
  const to = resized(area, { handle, by: plus(by, pull), keepsRatio: false });
  return { to, guides: levels.guides(to, parts) };
};
