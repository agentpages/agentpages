/** Where a line ends, and which way it leaves from there: one step along one axis. */
export interface LinePoint {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** A box on a slide, in px of the slide. */
export interface SlideArea {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type BoxSide = "top" | "right" | "bottom" | "left";

const WAYS: Readonly<Record<BoxSide, { dx: number; dy: number }>> = { top: { dx: 0, dy: -1 }, right: { dx: 1, dy: 0 }, bottom: { dx: 0, dy: 1 }, left: { dx: -1, dy: 0 } };

export interface SlideSpot {
  x: number;
  y: number;
}

export const middleOf = ({ left, top, width, height }: SlideArea): SlideSpot => ({ x: left + width / 2, y: top + height / 2 });

const SIDES: BoxSide[] = ["top", "bottom", "left", "right"];

/** The side of a box that looks at a spot: the one that is furthest that way, as a share of the box. */
const sideTo = (box: SlideArea, to: SlideSpot): BoxSide => {
  const { x, y } = middleOf(box);
  const reach = (side: BoxSide): number => (WAYS[side].dx * (to.x - x)) / Math.max(box.width, 1) + (WAYS[side].dy * (to.y - y)) / Math.max(box.height, 1);
  return SIDES.reduce((best, side) => (reach(side) > reach(best) ? side : best));
};

/** The end of a line at the side of a box, or at the side that looks at where the line goes. */
export const pointAt = (box: SlideArea, { side, to }: { side: BoxSide | undefined; to: SlideSpot }): LinePoint => {
  const way = WAYS[side ?? sideTo(box, to)];
  const { x, y } = middleOf(box);
  return { x: x + (way.dx * box.width) / 2, y: y + (way.dy * box.height) / 2, ...way };
};

/** How far a line goes on before it turns back. */
const DETOUR = 40;

/** Where a line turns that leaves both ends along one axis, each one way or the other. */
const turnOf = ([from, to]: [number, number], [way, other]: [number, number]): number => {
  if (way !== other) return (from + to) / 2;
  return way * (Math.max(way * from, way * to) + DETOUR);
};

const elbow = (from: LinePoint, to: LinePoint): string => {
  if (from.dx !== 0 && to.dx !== 0) return `H${String(turnOf([from.x, to.x], [from.dx, to.dx]))}V${String(to.y)}H${String(to.x)}`;
  if (from.dy !== 0 && to.dy !== 0) return `V${String(turnOf([from.y, to.y], [from.dy, to.dy]))}H${String(to.x)}V${String(to.y)}`;
  return from.dx === 0 ? `V${String(to.y)}H${String(to.x)}` : `H${String(to.x)}V${String(to.y)}`;
};

const curve = (from: LinePoint, to: LinePoint): string => {
  const reach = Math.max(DETOUR, Math.hypot(to.x - from.x, to.y - from.y) / 2.2);
  const [near, far] = [from, to].map(({ x, y, dx, dy }) => `${String(x + dx * reach)} ${String(y + dy * reach)}`);
  return `C${String(near)} ${String(far)} ${String(to.x)} ${String(to.y)}`;
};

export type LineRoute = "straight" | "elbow" | "curve";

/** The path of SVG between two ends. */
export const pathOf = ([from, to]: [LinePoint, LinePoint], route: LineRoute): string => {
  const start = `M${String(from.x)} ${String(from.y)}`;
  if (route === "elbow") return `${start}${elbow(from, to)}`;
  return `${start}${route === "curve" ? curve(from, to) : `L${String(to.x)} ${String(to.y)}`}`;
};

/** An end with the way that a straight line has there, which follows no axis. */
export const facing = (one: LinePoint, other: LinePoint): LinePoint => {
  const far = Math.max(1, Math.hypot(other.x - one.x, other.y - one.y));
  return { ...one, dx: (other.x - one.x) / far, dy: (other.y - one.y) / far };
};
