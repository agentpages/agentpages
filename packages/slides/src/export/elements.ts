import { lookOfElement, type SlideElement } from "@agentpages/deck";
import type { LaidOutElement, LaidOutImage, Placement, PptxNotice } from "@agentpages/pptx";
import type { SlideView } from "../draw/slide-view.js";
import type { SlideLayout, Source } from "../draw/source.js";
import { chartOf } from "./chart.js";
import { connector } from "./line.js";
import type { StillImages } from "./images.js";
import { type Paint, paintOf, pen } from "./paint.js";
import { tableOf } from "./table.js";
import { paragraphsOf } from "./text.js";

export interface Measuring extends Pick<Source, "contents" | "theme">, SlideLayout {
  slide: string;
  nodes: SlideView["drawn"];
  images: StillImages;
  notices: PptxNotice[];
  palette: Paint["palette"];
}

export interface Measured extends Measuring, Paint {
  node: Element;
  place: Placement;
}

const nodeOf = ({ nodes }: Measuring, id: string): Element => {
  const node = nodes.get(id);
  if (node === undefined) throw new Error(`No drawing for ${id}`);
  return node;
};

const shape = (one: SlideElement, context: Measured): LaidOutElement => {
  const { node, place, theme, palette } = context;
  const look = paintOf(node, context);
  const outline = pen(lookOfElement(theme, one)["border-top"], palette);
  const [child] = one.children;
  const text = child === undefined ? node : nodeOf(context, child.id);
  return {
    ...place, kind: "shape", shape: one.attributes.shape ?? "rect", ...look, ...(outline && { stroke: outline }),
    paragraphs: paragraphsOf(text, context),
  };
};

const group = async (one: SlideElement, context: Measured): Promise<LaidOutElement> => {
  const { node, place } = context;
  const children = await elementsOf(one.children, context);
  const look = paintOf(node, context);
  if (one.kind === "shape" || look.fill !== undefined || look.stroke !== undefined) {
    children.unshift({ kind: "shape", shape: one.attributes.shape ?? "rect", ...look, box: place.box, id: `${one.id}:back` });
  }
  return { ...place, kind: "group", children };
};

const picture = async (one: SlideElement & Pick<LaidOutImage, "kind">, context: Measured): Promise<LaidOutElement | undefined> => {
  const { kind } = one;
  const { place, images, node } = context;
  const bitmap = await images.bitmap(one, { node, box: place.box });
  if (bitmap === undefined) return undefined;
  if (kind === "frame") context.losses.push("Frame shows only its label");
  const css = getComputedStyle(node);
  if (css.objectFit !== "" && css.objectFit !== "fill") context.losses.push(`Picture fit ${css.objectFit}`);
  const { stroke } = paintOf(node, context);
  return { ...place, kind, alt: one.attributes.alt ?? "", ...bitmap, ...(stroke && { stroke }) };
};

const chartElement = (one: SlideElement, context: Measured): LaidOutElement | undefined => {
  const data = context.contents.get(one.id);
  if (data === undefined || !("csv" in data)) return undefined;
  const chart = chartOf(context.node, { ...context, attributes: one.attributes, csv: data.csv });
  return chart && { ...context.place, ...chart };
};

const contentOf = (one: SlideElement, context: Measured): LaidOutElement | undefined | Promise<LaidOutElement | undefined> => {
  const { node } = context;
  if (one.kind === "line") return connector(one, context);
  if (one.kind === "chart") return chartElement(one, context);
  if (one.kind === "text") return textOf(node, context);
  if (one.kind === "shape" && simple(one)) return shape(one, context);
  if (one.kind === "group" || one.kind === "shape") return group(one, context);
  return picture({ ...one, kind: one.kind }, context);
};

const simple = ({ children }: SlideElement): boolean => children.length === 0 || (children.length === 1 && children[0]?.kind === "text" && children[0].attributes.tag !== "table");

const textOf = (node: Element, context: Measured): LaidOutElement | undefined => {
  if (node instanceof HTMLTableElement) {
    const table = tableOf(node, context);
    return table && { ...context.place, ...table };
  }
  return { ...context.place, kind: "text", ...paintOf(node, context), paragraphs: paragraphsOf(node, context) };
};

const effects = (node: Element, one: SlideElement): string[] => {
  const css = getComputedStyle(node);
  const losses = ["filter", "box-shadow", "text-shadow"].filter((key) => {
    const value = css.getPropertyValue(key);
    return value !== "" && !value.endsWith("none");
  });
  if (one.attributes.step !== undefined || one.attributes.enter !== undefined) losses.push("Click animation");
  if (css.opacity !== "" && css.opacity !== "1") losses.push("Element opacity");
  if (css.mixBlendMode !== "" && css.mixBlendMode !== "normal") losses.push("Blend mode");
  return losses;
};

const measured = async (one: SlideElement, context: Measuring): Promise<LaidOutElement[]> => {
  const node = nodeOf(context, one.id);
  const area = context.boxOf(one.id);
  if (area === undefined) throw new Error(`No box for ${one.id}`);
  const { transform } = lookOfElement(context.theme, one);
  const rotation = transform?.startsWith("rotate(") === true ? Number(transform.slice(7, -4)) : 0;
  const box = { x: area.left, y: area.top, width: area.width, height: area.height };
  const losses = effects(node, one);
  const place = { box, rotation, id: one.id, alt: one.attributes.alt ?? "" };
  const result = await contentOf(one, { ...context, place, losses, node });
  if (result === undefined) losses.push(`Could not export ${one.kind}`);
  for (const loss of new Set(losses)) context.notices.push({ slide: context.slide, element: one.id, loss });
  return result === undefined ? [] : [result];
};

export const elementsOf = async (elements: readonly SlideElement[], context: Measuring): Promise<LaidOutElement[]> => {
  const level = (item: SlideElement): number => {
    const index = getComputedStyle(nodeOf(context, item.id)).zIndex;
    return index === "auto" ? 0 : Number(index);
  };
  const ordered = elements.toSorted((a, b) => level(a) - level(b));
  return (await Promise.all(ordered.map((item) => measured(item, context)))).flat();
};
