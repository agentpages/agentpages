import type { ElementAttributes, LineEnd } from "@agentpages/deck";
import { makeSvg } from "../dom/make.js";
import { type Box, facing, type LinePoint, middleOf, pathOf, pointAt, type Route, type Spot } from "./path.js";
import type { Stroke } from "./stroke.js";

/** The box of an element of the slide. Undefined when there is none with the id. */
export type BoxOf = (id: string) => Box | undefined;

const boxAt = (end: LineEnd, boxOf: BoxOf): Box | undefined => ("x" in end ? { left: end.x, top: end.y, width: 0, height: 0 } : boxOf(end.element));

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
  origin: Spot;
  boxOf: BoxOf;
}

/** Draws a line between its ends, as the parts of an `<svg>`. */
export const lineOf = ({ attributes, stroke, origin, boxOf }: LineLook): SVGElement | undefined => {
  const ends = endsOf(attributes, boxOf);
  if (ends === undefined || stroke === undefined) return undefined;
  const route: Route = attributes.route ?? "straight";
  const [from, to] = route === "straight" ? [facing(ends[0], ends[1]), facing(ends[1], ends[0])] : ends;
  const head = attributes.head ?? "end";
  const [hasStart, hasEnd] = [head === "start" || head === "both", head === "end" || head === "both"];
  const size = 10 + stroke.width * 3;
  const path = pathOf([hasStart ? beforeHead(from, size * 0.9) : from, hasEnd ? beforeHead(to, size * 0.9) : to], route);
  const tip = { size, colour: stroke.colour };
  const parts = [makeSvg("path", { attributes: { d: path, ...stroke.attributes } }), ...(hasStart ? [headAt(from, tip)] : []), ...(hasEnd ? [headAt(to, tip)] : [])];
  return makeSvg("g", { attributes: { transform: `translate(${String(-origin.x)} ${String(-origin.y)})` }, children: parts });
};
