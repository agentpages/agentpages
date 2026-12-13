/** A point, or how far something went. */
export interface Point {
  x: number;
  y: number;
}

/** A box whose sides are level. */
export interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const middleOf = ({ left, top, width, height }: Area): Point => ({ x: left + width / 2, y: top + height / 2 });

export const plus = (one: Point, other: Point): Point => ({ x: one.x + other.x, y: one.y + other.y });

export const minus = (one: Point, other: Point): Point => ({ x: one.x - other.x, y: one.y - other.y });

export const movedBy = <A extends Area>(area: A, { x, y }: Point): A => ({ ...area, left: area.left + x, top: area.top + y });

/** The smallest box around some points. */
export const aroundPoints = (points: readonly Point[]): Area => {
  const [across, down] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  const [left, top] = [Math.min(...across), Math.min(...down)];
  return { left, top, width: Math.max(...across) - left, height: Math.max(...down) - top };
};

export const cornersOf = ({ left, top, width, height }: Area): Point[] => [
  { x: left, y: top },
  { x: left + width, y: top },
  { x: left + width, y: top + height },
  { x: left, y: top + height },
];

/** The smallest box around some others, of which there is at least one. */
export const aroundAll = (areas: readonly Area[]): Area => aroundPoints(areas.flatMap(cornersOf));

export const holdsPoint = ({ left, top, width, height }: Area, { x, y }: Point): boolean => x >= left && x <= left + width && y >= top && y <= top + height;

export const touches = (one: Area, other: Area): boolean =>
  one.left <= other.left + other.width && other.left <= one.left + one.width && one.top <= other.top + other.height && other.top <= one.top + one.height;

/** A box that is larger by so much on every side. */
export const widened = ({ left, top, width, height }: Area, by: number): Area => ({ left: left - by, top: top - by, width: width + 2 * by, height: height + 2 * by });
