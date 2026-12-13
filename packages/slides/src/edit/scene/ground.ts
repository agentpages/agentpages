import { type Area, middleOf, minus, plus, type Point } from "../../arrange/geometry/area.js";
import { areaAt, type TurnedArea, turnedPoint } from "../../arrange/geometry/turn.js";

/** What the place of a pinned element counts from: the slide, or a box on it. */
export interface Ground {
  area: TurnedArea;
  /** How wide its border is at its left and its top, which a place does not count. */
  border: Point;
}

const halfOf = ({ width, height }: Area): Point => ({ x: width / 2, y: height / 2 });

/** A box of the slide as its ground has it. */
export const standingOn = ({ area, border }: Ground, box: TurnedArea): TurnedArea => {
  const way = turnedPoint(minus(middleOf(box), middleOf(area)), -area.angle);
  return { ...areaAt(minus(plus(way, halfOf(area)), border), box), angle: box.angle - area.angle };
};
