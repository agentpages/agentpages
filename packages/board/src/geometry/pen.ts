import { type BoardPoint, MOST_COORDINATE } from "@agentpages/protocol";
import type { BoardPen } from "../elements/types.js";

type Stroke = Pick<BoardPen, "at" | "points">;

/** The points that a pen stroke goes through. */
export const pointsOf = ({ at, points }: Stroke): BoardPoint[] => {
  let [x, y] = at;
  return points.split(" ").map((step) => {
    const [dx, dy] = step.split(",").map(Number);
    x += Number(dx);
    y += Number(dy);
    return { x, y };
  });
};

/** The nearest number that a coordinate may be. */
export const coordinate = (value: number): number => Math.min(Math.max(Math.round(value), -MOST_COORDINATE), MOST_COORDINATE) + 0;

/** A pen stroke through some points, at most 2,000, of which there is one at least. */
export const strokeThrough = (points: readonly BoardPoint[]): Stroke => {
  const whole = points.map(({ x, y }) => ({ x: coordinate(x), y: coordinate(y) }));
  const at: [number, number] = [Math.min(...whole.map(({ x }) => x)), Math.min(...whole.map(({ y }) => y))];
  let last = { x: at[0], y: at[1] };
  const steps = whole.map((point) => {
    const step = `${String(point.x - last.x)},${String(point.y - last.y)}`;
    last = point;
    return step;
  });
  return { at, points: steps.join(" ") };
};
