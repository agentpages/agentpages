import type { Board } from "@agentpages/board";
import { type Area, aroundPoints, caughtBetween, type Point } from "@agentpages/parts";
import { type BeginGesture, NOTHING_DONE } from "../session/outcome.js";
import { areaOf, boxAroundAll, drawnOf } from "../session/places.js";

interface FrameStart {
  from: Point;
  /** The group whose elements it selects. Null when it selects what is in none. */
  within: string | null;
  /** What stays selected. */
  beside?: readonly string[] | undefined;
}

const areasIn = (board: Board, group: string | null): Map<string, Area> =>
  new Map(
    board.childrenOf(group).flatMap((id): [string, Area][] => {
      const box = boxAroundAll(board, drawnOf(board, [id]));
      return box === undefined ? [] : [[id, areaOf(box)]];
    }),
  );

/** Selects what a frame touches that is drawn over the board. */
export const framing = ({ from, within, beside }: FrameStart): BeginGesture => (board) => {
  const areas = areasIn(board, within);
  return ({ at }) => {
    const caught = caughtBetween([from, at], areas);
    return { ...NOTHING_DONE, marks: { marquee: [aroundPoints([from, at])] }, selects: beside === undefined ? caught : [...new Set([...beside, ...caught])] };
  };
};
