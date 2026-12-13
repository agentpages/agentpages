import { lookOfElement, type SlideElement } from "@agentpages/deck";
import type { Edge, LaidOutElement, Pen, Placement } from "@agentpages/pptx";
import type { Measured } from "./context.js";
import { background, borders, pen, sides } from "./paint.js";

interface Outline extends Measured {
  one: SlideElement;
}

const rule = ({ id, box }: Placement, [side, stroke]: [Edge, Pen]): LaidOutElement => {
  const { x, y, width, height } = box;
  const half = stroke.width / 2;
  const vertical = side === "left" || side === "right";
  const line = vertical
    ? { x: x + (side === "left" ? half : width - half), y, height, width: 0 }
    : { x, y: y + (side === "top" ? half : height - half), width, height: 0 };
  return { id: `${id}:${side}`, kind: "line", box: line, route: "straight", head: "none", stroke };
};

const outline = ({ node, palette, place, one, theme }: Outline) => {
  if (node.querySelector(":scope > svg.behind") !== null) return { stroke: pen(lookOfElement(theme, one)["border-top"], palette), lines: [] };
  const edges = borders(getComputedStyle(node), palette);
  const uniform = new Set(sides.map((side) => JSON.stringify(edges[side]))).size === 1;
  const lines = uniform ? [] : sides.flatMap((side) => {
    const stroke = edges[side];
    return stroke === undefined ? [] : [rule(place, [side, stroke])];
  });
  return { stroke: uniform ? edges.left : undefined, lines };
};

const layers = (context: Outline) => {
  const { node } = context;
  const { lines, stroke } = outline(context);
  const fill = background(getComputedStyle(node.querySelector(":scope > div.behind") ?? node), context);
  return { lines, look: { ...(fill !== undefined && { fill }), ...(stroke && { stroke }) } };
};

const backdrop = ({ place, one }: Outline, look: ReturnType<typeof layers>["look"]): LaidOutElement[] => {
  if (one.kind !== "shape" && Object.keys(look).length === 0) return [];
  return [{ kind: "shape", id: `${place.id}:back`, shape: one.attributes.shape ?? "rect", box: place.box, ...look }];
};

export const decorate = (item: LaidOutElement, context: Outline): LaidOutElement => {
  if (item.kind === "line") return item;
  const { place } = context;
  const { lines, look } = layers(context);
  const group = (body: LaidOutElement[]): LaidOutElement => ({ ...place, kind: "group", children: body.concat(lines) });
  const inside = { ...item, rotation: 0, id: `${item.id}:body` };
  if (inside.kind === "shape" || inside.kind === "text") {
    return lines.length === 0 ? { ...item, ...look } : group([{ ...inside, ...look }]);
  }
  const children = backdrop(context, look);
  if (inside.kind === "group") return group(children.concat(inside.children));
  if (children.length + lines.length === 0) return item;
  return group([...children, inside]);
};
