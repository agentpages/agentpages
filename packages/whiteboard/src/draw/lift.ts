import { boxAround } from "@agentpages/board";
import type { BoardBox } from "@agentpages/protocol";
import { touches } from "../canvas/camera.js";

/** With more layers than this a browser takes longer to put them together than to paint the board anew. */
const MOST = 600;

/**
 * What gets a layer of its own while some elements change, so that the others are not painted anew: those elements, and
 * all that lies over them, as a layer is painted over what has none. Gives nothing when that is too much. `placed` is in
 * the order of painting.
 */
export const liftedWith = (changing: ReadonlySet<string>, placed: ReadonlyMap<string, { box: BoardBox }>): ReadonlySet<string> => {
  const lifted = new Map<string, BoardBox>();
  let all: BoardBox | undefined;
  const isOver = (box: BoardBox): boolean => all !== undefined && touches(box, all) && Array.from(lifted.values()).some((under) => touches(box, under));
  for (const [id, { box }] of changing.size === 0 ? [] : placed) {
    if (!changing.has(id) && !isOver(box)) continue;
    lifted.set(id, box);
    all = boxAround([all ?? box, box]);
    if (lifted.size > MOST) return new Set();
  }
  return new Set(lifted.keys());
};
