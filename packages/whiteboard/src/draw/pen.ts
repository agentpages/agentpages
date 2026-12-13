import { type BoardPen, pointsOf } from "@agentpages/board";
import { makeSvg } from "@agentpages/parts";
import type { BoardPoint } from "@agentpages/protocol";
import { drawing, said } from "./drawing.js";

const middleOf = (one: BoardPoint, other: BoardPoint): BoardPoint => ({ x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 });

/** A curve that bends at each point and goes through the middle between each two. Of one point it is a dot. */
const curveThrough = (points: readonly BoardPoint[]): string => {
  const bends = points.slice(1).map((point, at) => {
    const before = points[at] ?? point;
    return `Q${said(before)} ${said(middleOf(before, point))}`;
  });
  return `M${points.slice(0, 1).map(said).toString()}${bends.join("")}L${points.slice(-1).map(said).toString()}`;
};

/** What a pen stroke is drawn of, from a corner of the board. */
export const penParts = (pen: BoardPen, corner: BoardPoint): Element[] => {
  const d = curveThrough(pointsOf(pen).map(({ x, y }) => ({ x: x - corner.x, y: y - corner.y })));
  return [drawing(["reach", "stroke"].map((name) => makeSvg("path", { attributes: { class: name, d } })))];
};
