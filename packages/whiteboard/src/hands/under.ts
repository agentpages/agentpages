import { pickedBy } from "@agentpages/parts";
import { pathTo } from "../session/places.js";
import type { Session } from "../session/session.js";

/** What a pointer is over. */
export interface UnderPointer {
  /** The elements there, from the outside in. */
  path: readonly string[];
  /** What of them is selected already. */
  held: string | undefined;
  /** What a click selects. */
  picked: string | undefined;
}

/** What a click on an element is on, and what it selects. Without an element it is on empty board. */
export const underAt = ({ board, selected, around }: Session, element: string | undefined): UnderPointer => {
  const path = element === undefined || board === undefined ? [] : pathTo(board, element);
  const held = path.find((id) => selected.includes(id));
  return { path, held, picked: held ?? pickedBy({ path, passed: 0 }, around) };
};
