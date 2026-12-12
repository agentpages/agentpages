import type { ElementAttributes, LineEnd } from "@agentpages/deck";
import { makeSvg } from "../dom/make.js";
import { type SlideArea, facing, type LinePoint, middleOf, pathOf, pointAt, type LineRoute, type SlideSpot } from "./path.js";
import type { Stroke } from "./stroke.js";

/** The box of an element of the slide. Undefined when there is none with the id. */
export type BoxOf = (id: string) => SlideArea | undefined;

const boxAt = (end: LineEnd, boxOf: BoxOf): SlideArea | undefined => ("x" in end ? { left: end.x, top: end.y, width: 0, height: 0 } : boxOf(end.element));

const sideOf = (end: LineEnd): Parameters<typeof pointAt>[1]["side"] => ("x" in end ? undefined : end.side);

/** The two ends of a line. Undefined while one of them is at nothing. */
const endsOf = ({ from, to }: ElementAttributes, boxOf: BoxOf): [LinePoint, LinePoint] | undefined => {
  if (from === undefined || to === undefined) return undefined;
  const [near, far] = [boxAt(from, boxOf), boxAt(to, boxOf)];
  if (near === undefined || far === undefined) return undefined;
  return [pointAt(near, { side: sideOf(from), to: middleOf(far) }), pointAt(far, { side: sideOf(to), to: middleOf(near) })];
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
  origin: SlideSpot;
  boxOf: BoxOf;
}

type Ends = [LinePoint, LinePoint];

/** The ends as they are drawn: a straight line leaves each of them for the other. */
const routed = ([from, to]: Ends, route: LineRoute): Ends => (route === "straight" ? [facing(from, to), facing(to, from)] : [from, to]);

/** Says which ends have a head. */
const HEADS: Readonly<Record<NonNullable<ElementAttributes["head"]>, { start: boolean; end: boolean }>> = {
  none: { start: false, end: false },
  start: { start: true, end: false },
  end: { start: false, end: true },
  both: { start: true, end: true },
};

/** The line, which stops before the tips of its heads, and the heads. */
const partsOf = ([from, to]: Ends, { attributes: { head = "end", route = "straight" }, stroke }: { attributes: ElementAttributes; stroke: Stroke }): SVGElement[] => {
  const { start, end } = HEADS[head];
  const size = 10 + stroke.width * 3;
  const path = pathOf([start ? beforeHead(from, size * 0.9) : from, end ? beforeHead(to, size * 0.9) : to], route);
  const heads = [...(start ? [from] : []), ...(end ? [to] : [])];
  return [makeSvg("path", { attributes: { d: path, ...stroke.attributes } }), ...heads.map((tip) => headAt(tip, { size, colour: stroke.colour }))];
};

/** Draws a line between its ends, as the parts of an `<svg>`. */
export const lineOf = ({ attributes, stroke, origin, boxOf }: LineLook): SVGElement | undefined => {
  const ends = endsOf(attributes, boxOf);
  if (ends === undefined || stroke === undefined) return undefined;
  const parts = partsOf(routed(ends, attributes.route ?? "straight"), { attributes, stroke });
  return makeSvg("g", { attributes: { transform: `translate(${String(-origin.x)} ${String(-origin.y)})` }, children: parts });
};
