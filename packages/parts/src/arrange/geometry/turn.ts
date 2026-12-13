import { type Area, aroundPoints, cornersOf, middleOf, minus, plus, type Point } from "./area.js";

/** A box that is turned about its middle, clockwise, in degrees. Its sides are those that it has unturned. */
export interface TurnedArea extends Area {
  angle: number;
}

/** A point turned about where both axes are 0. */
export const turnedPoint = ({ x, y }: Point, angle: number): Point => {
  const [sin, cos] = [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)];
  return { x: x * cos - y * sin, y: x * sin + y * cos };
};

/** The level box around a turned one. */
export const levelArea = (area: TurnedArea): Area => {
  const middle = middleOf(area);
  return aroundPoints(cornersOf(area).map((corner) => plus(middle, turnedPoint(minus(corner, middle), area.angle))));
};

/** A box by its middle. */
export const areaAt = ({ x, y }: Point, { width, height }: Pick<Area, "width" | "height">): Area => ({ left: x - width / 2, top: y - height / 2, width, height });

/** An angle from -179 to 180 in whole degrees. */
const wholeTurn = (angle: number): number => 180 - ((((180 - Math.round(angle)) % 360) + 360) % 360);

const STEP = 15;

/** How near a turn comes to a level or a half-level one before it takes that. */
const NEAR = 3;

const steppedTurn = (angle: number): number => Math.round(angle / STEP) * STEP;

const easedTurn = (angle: number): number => {
  const even = Math.round(angle / 45) * 45;
  return Math.abs(angle - even) < NEAR ? even : angle;
};

const directionTo = (from: Point, to: Point): number => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;

/** How something is dragged around its middle: from where, and whether it goes in steps or is free but for the even turns. */
export interface TurnPull {
  from: Point;
  to: Point;
  isStepped: boolean;
}

/** A box after it was dragged around its middle. */
export const turned = (area: TurnedArea, { from, to, isStepped }: TurnPull): TurnedArea => {
  const middle = middleOf(area);
  const angle = area.angle + directionTo(middle, to) - directionTo(middle, from);
  return { ...area, angle: wholeTurn(isStepped ? steppedTurn(angle) : easedTurn(angle)) };
};
