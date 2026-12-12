import { lookOfElement, placesOf, type SlideElement, type Style } from "@agentpages/deck";
import { classesOf } from "./blocks.js";
import { DRAWS } from "./kinds.js";
import { drawShape } from "./shape.js";
import type { Drawing } from "./source.js";
import { dress } from "./style.js";

/** What a screen reader is told of what is no text and no picture. */
const tell = (element: Element, { kind, attributes: { alt, title }, children }: SlideElement): void => {
  const words = alt ?? title;
  if (words === undefined || kind === "picture" || kind === "video" || kind === "frame") return;
  element.setAttribute("role", children.length > 0 ? "group" : "img");
  element.setAttribute("aria-label", words);
};

const setGiven = (element: Element, attributes: Record<string, string | undefined>): void => {
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined) element.setAttribute(name, value);
};

const drawOne = (one: SlideElement, { place, drawing }: { place: Style; drawing: Drawing }): Element => {
  const { id, kind, classes, style, attributes } = one;
  const element = DRAWS[kind](one, drawing);
  setGiven(element, { "data-element": id, class: classesOf(drawing.theme, [...classes]), lang: attributes.lang, dir: attributes.dir });
  dress(element, { ...place, ...style });
  if (kind === "shape" && element instanceof HTMLElement) drawShape(element, { shape: attributes.shape, look: lookOfElement(drawing.theme, one) });
  tell(element, one);
  drawing.drawn.set(id, element);
  return element;
};

/** A line lies over the whole slide, whatever it says of its place. */
const asPainted = (one: SlideElement): SlideElement => (one.kind === "line" ? { ...one, style: { ...one.style, position: "absolute" } } : one);

/** Draws elements that stand together, so that the browser paints them in their order. */
export const drawElements = (elements: readonly SlideElement[], drawing: Drawing): Element[] => {
  const places = placesOf(drawing.theme, elements.map(asPainted));
  return elements.map((one, at) => drawOne(one, { place: places[at] ?? {}, drawing }));
};
