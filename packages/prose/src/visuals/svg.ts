import { lineAt, type XmlChild, type XmlElement, XmlError, xmlOf } from "./xml.js";

/** The elements a drawing may have. Nothing that runs, loads or holds HTML. */
export const SVG_ELEMENTS: readonly string[] = [
  "svg", "g", "defs", "title", "desc", "symbol", "use", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan",
  "linearGradient", "radialGradient", "stop", "marker", "clipPath", "mask", "pattern",
];

/** The attributes a drawing may have. `href` and `url()` lead only within the drawing. No `style`, no events. */
export const SVG_ATTRIBUTES: readonly string[] = [
  "xmlns", "id", "class", "viewBox", "preserveAspectRatio", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry",
  "fx", "fy", "d", "points", "transform", "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray",
  "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "opacity", "clip-path", "clip-rule", "mask", "font-family",
  "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline", "letter-spacing", "dx", "dy", "rotate", "textLength",
  "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "spreadMethod", "markerWidth", "markerHeight", "refX",
  "refY", "orient", "markerUnits", "marker-start", "marker-mid", "marker-end", "patternUnits", "patternTransform", "maskUnits", "clipPathUnits",
  "href", "xlink:href", "xmlns:xlink", "vector-effect", "paint-order", "role", "aria-label", "visibility", "display",
];

const OUTSIDE = /url\(\s*['"]?(?!#)|^\s*(?!#)\S/iu;

const isLink = (name: string): boolean => name === "href" || name === "xlink:href";

const attrError = ([name, value]: [string, string]): string | undefined => {
  if (!SVG_ATTRIBUTES.includes(name)) return `${name}= is not allowed in a drawing`;
  if (isLink(name) ? OUTSIDE.test(value) : /url\(\s*['"]?(?!#)/iu.test(value)) return `${name}="${value}" leads outside the drawing: only #id`;
  return undefined;
};

const isElement = (child: XmlChild): child is XmlElement => "name" in child;

const errorsIn = (element: XmlElement): { error: string; at: number }[] => [
  ...(SVG_ELEMENTS.includes(element.name) ? [] : [{ error: `<${element.name}> is no element a drawing may have`, at: element.at }]),
  ...element.attrs.flatMap((attr) => [attrError(attr)].filter((error) => error !== undefined).map((error) => ({ error, at: element.at }))),
  ...element.children.filter(isElement).flatMap(errorsIn),
];

const MOST_ERRORS = 5;

/**
 * Reads a drawing: one `<svg>` of the elements and attributes above, and nothing outside it. Its words are those of its
 * `<text>` elements, and one with an `id` is a label, which a person may reword and an agent may name.
 */
export const drawingOf = (source: string): { ok: XmlElement } | { errors: string[] } => {
  let root: XmlElement;
  try {
    root = xmlOf(source);
  } catch (error) {
    if (error instanceof XmlError) return { errors: [`At ${lineAt(source, error.at)}: ${error.message}`] };
    throw error;
  }
  const errors = [...(root.name === "svg" ? [] : [{ error: "The outer element is not <svg>", at: root.at }]), ...errorsIn(root)];
  if (errors.length === 0) return { ok: root };
  const hint = errors.some(({ error }) => error.startsWith("<")) ? [`The elements allowed: ${SVG_ELEMENTS.join(", ")}.`] : [];
  return { errors: [...errors.slice(0, MOST_ERRORS).map(({ error, at }) => `At ${lineAt(source, at)}: ${error}.`), ...hint] };
};

/** A `<text>` with an `id`, its words, and where they are in the source. */
export interface Label {
  id: string;
  text: string;
  from: number;
  to: number;
}

/** The labels of a drawing: each `<text>` with an `id` that holds only words. */
export const labelsOf = (element: XmlElement): Label[] => {
  const id = element.attrs.find(([name]) => name === "id")?.[1];
  const [words, ...more] = element.children;
  if (element.name === "text" && id !== undefined && words !== undefined && !isElement(words) && more.length === 0) return [{ id, ...words }];
  return element.children.filter(isElement).flatMap(labelsOf);
};
