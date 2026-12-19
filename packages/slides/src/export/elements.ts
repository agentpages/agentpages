import { lookOfElement, type SlideElement } from "@agentpages/deck";
import type { LaidOutElement, LaidOutImage } from "@agentpages/pptx";
import type { Measured, Measuring } from "./context.js";
import { chartOf } from "./chart.js";
import { connector } from "./line.js";
import { decorate } from "./outline.js";
import { isClear } from "./paint.js";
import { tableOf } from "./table.js";
import { textBox } from "./text.js";
import { effects, isBordered, pictureStyles } from "./styles.js";

interface Shown {
  one: SlideElement;
  node: Element;
}

const shownOf = (elements: readonly SlideElement[], { nodes }: Measuring): Shown[] =>
  elements.flatMap((one) => Array.from(nodes).filter(([id]) => id === one.id).map(([, node]) => ({ one, node })));

const shape = ({ attributes: { shape: preset = "rect" }, children }: SlideElement, context: Measured): LaidOutElement => {
  const [words = context] = shownOf(children, context);
  return textBox(words.node, { ...context, shape: preset });
};

const picture = async (one: SlideElement & Pick<LaidOutImage, "kind">, context: Measured): Promise<LaidOutElement | undefined> => {
  const { kind } = one;
  const { place, images, node } = context;
  const bitmap = await images.bitmap(one, { node, box: place.box });
  if (bitmap === undefined) return undefined;
  if (kind === "frame") context.losses.push("Frame shows only its label");
  pictureStyles(getComputedStyle(node), context.losses);
  return { ...place, kind, ...bitmap };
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
  if (one.kind === "shape" && holdsWordsOnly(one, context)) return shape(one, context);
  if (one.kind === "group" || one.kind === "shape") return elementsOf(one.children, context).then((children) => ({ ...context.place, kind: "group", children }));
  return picture({ ...one, kind: one.kind }, context);
};

const isUnstyled = ({ one, node }: Shown, { theme }: Measuring): boolean => {
  const css = getComputedStyle(node);
  return effects(node, one).length === 0 && css.backgroundImage === "none" && isClear(css.backgroundColor) && !isBordered(css)
    && rotationOf(lookOfElement(theme, one).transform) === 0;
};

const holdsWordsOnly = ({ children }: SlideElement, context: Measured): boolean =>
  children.length < 2 && children.every(({ kind, attributes }) => kind === "text" && attributes.tag !== "table")
    && shownOf(children, context).every((shown) => isUnstyled(shown, context));

const textOf = (node: Element, context: Measured): LaidOutElement | undefined => {
  if (node instanceof HTMLTableElement) {
    const table = tableOf(node, context);
    return table && { ...context.place, ...table };
  }
  return textBox(node, context);
};

/** The degrees of `rotate(12deg)`, and 0 for `none` and nothing. */
const rotationOf = (transform = ""): number => Number(transform.slice(7, -4));

const measured = async ({ one, node }: Shown, context: Measuring): Promise<LaidOutElement[]> => {
  const { transform } = lookOfElement(context.theme, one);
  const { left: x, top: y, width, height } = context.areaOf(node);
  const box = { x, y, width, height };
  const losses = effects(node, one);
  const place = { box, rotation: rotationOf(transform), id: one.id, alt: one.attributes.alt };
  const current = { ...context, place, losses, node };
  const content = await contentOf(one, current);
  const result = content && decorate(content, { ...current, one });
  if (result === undefined) losses.push(`Could not export ${one.kind}`);
  for (const loss of new Set(losses)) context.notices.push({ slide: context.slide, element: one.id, loss });
  return result === undefined ? [] : [result];
};

const levelOf = ({ node }: Shown): number => {
  const { zIndex } = getComputedStyle(node);
  return zIndex === "auto" ? 0 : Number(zIndex);
};

export const elementsOf = async (elements: readonly SlideElement[], context: Measuring): Promise<LaidOutElement[]> => {
  const ordered = shownOf(elements, context).toSorted((a, b) => levelOf(a) - levelOf(b));
  return (await Promise.all(ordered.map((shown) => measured(shown, context)))).flat();
};
