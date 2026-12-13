import type { ElementAttributes, LineEnd } from "@agentpages/deck";
import { type Area, middleOf } from "../arrange/geometry/area.js";
import { makeSvg } from "@agentpages/parts";
import { type BoxSide, facing, type LinePoint, type LineRoute, pathOf, pointAt } from "./path.js";
import type { Stroke } from "./stroke.js";

/** The box of an element of the slide. Undefined when there is none with the id. */
export type BoxOf = (id: string) => Area | undefined;

/** What a line ends at: a box and the side of it, when it says one. A spot is a box of no size. */
const placeOf = (end: LineEnd, boxOf: BoxOf): { box: Area | undefined; side?: BoxSide | undefined } =>
  "x" in end ? { box: { left: end.x, top: end.y, width: 0, height: 0 } } : { box: boxOf(end.element), side: end.side };

/** The two ends of a line. Undefined while one of them is at nothing. */
const endsOf = ({ from, to }: ElementAttributes, boxOf: BoxOf): [LinePoint, LinePoint] | undefined => {
  if (from === undefined || to === undefined) return undefined;
  const [near, far] = [placeOf(from, boxOf), placeOf(to, boxOf)];
  if (near.box === undefined || far.box === undefined) return undefined;
  return [pointAt(near.box, { side: near.side, to: middleOf(far.box) }), pointAt(far.box, { side: far.side, to: middleOf(near.box) })];
};

/** An end moved out by the size of its head, so that the line does not show beside the tip. */
const beforeHead = (end: LinePoint, size: number): LinePoint => ({ ...end, x: end.x + end.dx * size, y: end.y + end.dy * size });

const headAt = ({ x, y, dx, dy }: LinePoint, { size, colour }: { size: number; colour: string }): SVGElement =>
  makeSvg("path", {
    attributes: {
      d: `M0 0L${String(size)} ${String(size / 2)}V${String(-size / 2)}Z`,
      fill: colour,
      transform: `translate(${String(x)} ${String(y)}) rotate(${String((Math.atan2(dy, dx) * 180) / Math.PI)})`,
    },
  });

export interface LineLook {
  attributes: ElementAttributes;
  stroke: Stroke | undefined;
  /** Where the drawing begins on the slide. */
  origin: Pick<Area, "left" | "top">;
  boxOf: BoxOf;
}

type Ends = [LinePoint, LinePoint];

/** The ends as they are drawn: a straight line leaves each of them for the other. */
const routed = ([from, to]: Ends, route: LineRoute): Ends => (route === "straight" ? [facing(from, to), facing(to, from)] : [from, to]);

interface Parts {
  head: NonNullable<ElementAttributes["head"]>;
  route: LineRoute;
  stroke: Stroke;
}

/** The line, which stops before the tips of its heads, and the heads. */
const partsOf = ([from, to]: Ends, { head, route, stroke }: Parts): SVGElement[] => {
  const hasHead = (end: "start" | "end"): boolean => head === end || head === "both";
  const size = 10 + stroke.width * 3;
  const path = pathOf([hasHead("start") ? beforeHead(from, size * 0.9) : from, hasHead("end") ? beforeHead(to, size * 0.9) : to], route);
  const heads = [...(hasHead("start") ? [from] : []), ...(hasHead("end") ? [to] : [])];
  return [makeSvg("path", { attributes: { d: path, ...stroke.attributes } }), ...heads.map((tip) => headAt(tip, { size, colour: stroke.colour }))];
};

/** Draws a line between its ends, as the parts of an `<svg>`. */
export const lineOf = ({ attributes, stroke, origin, boxOf }: LineLook): SVGElement | undefined => {
  const ends = endsOf(attributes, boxOf);
  if (ends === undefined || stroke === undefined) return undefined;
  const { head = "end", route = "straight" } = attributes;
  const parts = partsOf(routed(ends, route), { head, route, stroke });
  return makeSvg("g", { attributes: { transform: `translate(${String(-origin.left)} ${String(-origin.top)})` }, children: parts });
};
