import { lookOfElement, type SlideElement } from "@agentpages/deck";
import type { LaidOutElement, LaidOutImage } from "@agentpages/pptx";
import type { Measured, Measuring } from "./context.js";
import { chartOf } from "./chart.js";
import { connector } from "./line.js";
import { decorate } from "./outline.js";
import { tableOf } from "./table.js";
import { textBox } from "./lines.js";
import { effects, pictureStyles } from "./styles.js";

const nodeOf = ({ nodes }: Measuring, id: string): Element => {
  const node = nodes.get(id);
  if (node === undefined) throw new Error(`No drawing for ${id}`);
  return node;
};

const shape = (one: SlideElement, context: Measured): LaidOutElement => {
  const [child] = one.children;
  const node = child === undefined ? context.node : nodeOf(context, child.id);
  return textBox(node, { ...context, shape: one.attributes.shape ?? "rect" });
};

const picture = async (one: SlideElement & Pick<LaidOutImage, "kind">, context: Measured): Promise<LaidOutElement | undefined> => {
  const { kind } = one;
  const { place, images, node } = context;
  const bitmap = await images.bitmap(one, { node, box: place.box });
  if (bitmap === undefined) return undefined;
  if (kind === "frame") context.losses.push("Frame shows only its label");
  pictureStyles(getComputedStyle(node), context.losses);
  return { ...place, kind, alt: one.attributes.alt ?? "", ...bitmap };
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
  if (one.kind === "group" || one.kind === "shape") return elementsOf(one.children, context).then((children) => ({ ...context.place, kind: "group", children }));
  return picture({ ...one, kind: one.kind }, context);
};

const simple = ({ children }: SlideElement): boolean => children.length === 0 || (children.length === 1 && children[0]?.kind === "text" && children[0].attributes.tag !== "table");

const textOf = (node: Element, context: Measured): LaidOutElement | undefined => {
  if (node instanceof HTMLTableElement) {
    const table = tableOf(node, context);
    return table && { ...context.place, ...table };
  }
  return textBox(node, context);
};

const rotationOf = (transform?: string): number => transform?.startsWith("rotate(") === true ? Number(transform.slice(7, -4)) : 0;

const measured = async (one: SlideElement, context: Measuring): Promise<LaidOutElement[]> => {
  const node = nodeOf(context, one.id);
  const area = context.boxOf(one.id);
  if (area === undefined) throw new Error(`No box for ${one.id}`);
  const { transform } = lookOfElement(context.theme, one);
  const rotation = rotationOf(transform);
  const box = { x: area.left, y: area.top, width: area.width, height: area.height };
  const losses = effects(node, one);
  const place = { box, rotation, id: one.id, alt: one.attributes.alt ?? "" };
  const current = { ...context, place, losses, node };
  const content = await contentOf(one, current);
  const result = content && decorate(content, { ...current, one });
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
