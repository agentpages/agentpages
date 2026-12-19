import { lookOfElement, type LineEnd, type SlideElement } from "@agentpages/deck";
import type { ConnectionSite, LaidOutElement } from "@agentpages/pptx";
import { endsOf } from "../draw/line.js";
import type { LinePoint } from "../draw/path.js";
import type { Measured } from "./context.js";
import { pen } from "./paint.js";

/** PowerPoint counts the sides of a box from the top to the left. */
const site = ({ dx, dy }: LinePoint): number => dx === 0 ? 1 + dy : 2 + dx;

const binding = (context: Measured, [end, point]: [LineEnd | undefined, LinePoint]): ConnectionSite | undefined => {
  const { element } = { element: undefined, ...end };
  if (element === undefined) return undefined;
  const side = site(point);
  const isEllipse = Array.from(context.nodes).some(([id, node]) => id === element && node.localName === "shape" && getComputedStyle(node).borderTopLeftRadius === "50%");
  return { element, site: isEllipse ? side * 2 : side };
};

export const connector = (one: SlideElement, context: Measured): LaidOutElement | undefined => {
  const { theme, boxOf, place, palette } = context;
  const stroke = pen(lookOfElement(theme, one)["border-top"], palette);
  const ends = endsOf(one.attributes, boxOf);
  if (stroke === undefined || ends === undefined) return undefined;
  const [a, b] = ends;
  const { from, to, route = "straight", head = "end" } = one.attributes;
  const box = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
  return { ...place, kind: "line", box, route, head, stroke, flipX: a.x > b.x, flipY: a.y > b.y, from: binding(context, [from, a]), to: binding(context, [to, b]) };
};
