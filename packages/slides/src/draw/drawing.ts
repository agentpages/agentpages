import { isDrawingAttribute, isDrawingTag } from "@agentpages/deck";

const SVG = "http://www.w3.org/2000/svg";

/** What a drawing has of an element: its name and attributes as far as a drawing may have them, and what is in it. */
const copied = (from: Element): SVGElement => {
  const to = document.createElementNS(SVG, from.localName);
  for (const { name, value } of from.attributes) if (isDrawingAttribute(name, value)) to.setAttribute(name.replace("xlink:", ""), value);
  to.append(...[...from.childNodes].flatMap(copiedNode));
  return to;
};

const copiedNode = (node: Node): (Element | string)[] => {
  if (node instanceof Element) return isDrawingTag(node.localName) ? [copied(node)] : [];
  return node instanceof Text ? [node.data] : [];
};

/** A drawing from its source, made anew of what drawings may have. Nothing in it runs, loads or leads anywhere. */
export const drawingOf = (source: string): SVGElement => {
  const parsed = new DOMParser().parseFromString(source, "text/html").querySelector("svg");
  return parsed === null ? document.createElementNS(SVG, "svg") : copied(parsed);
};
