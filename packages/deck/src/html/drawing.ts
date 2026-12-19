/** What a drawing may be made of. */
export const DRAWING_TAGS: readonly string[] = [
  "svg", "g", "defs", "title", "desc", "symbol", "use", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan",
  "linearGradient", "radialGradient", "stop", "marker", "clipPath", "mask", "pattern",
];

/** The attributes that say what a part of a drawing looks like, which CSS may say as well. */
export const DRAWING_LOOKS: readonly string[] = [
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin",
  "stroke-miterlimit", "opacity", "clip-path", "clip-rule", "mask", "font-family", "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline",
  "letter-spacing", "stop-color", "stop-opacity", "marker-start", "marker-mid", "marker-end", "vector-effect", "paint-order", "visibility",
];

const TAGS = new Set(DRAWING_TAGS);

const ATTRIBUTES = new Set([
  ...DRAWING_LOOKS,
  "id", "viewBox", "preserveAspectRatio", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "d", "points", "transform",
  "dx", "dy", "rotate", "textLength", "offset", "gradientUnits", "gradientTransform", "spreadMethod", "markerWidth", "markerHeight", "refX", "refY", "orient", "markerUnits",
  "patternUnits", "patternTransform", "maskUnits", "clipPathUnits", "href", "xlink:href",
]);

const INNER_URL = /url\(\s*(?:#[^)'"]*|'#[^)'"]*'|"#[^)'"]*")\s*\)/giu;

/** What can load something, or hide in an escape that it does. */
const LOADS = /(?:url|image|image-set|cross-fade|element|src)\(|\\/iu;

/** Whether a drawing may hold this tag. */
export const isDrawingTag = (tag: string): boolean => TAGS.has(tag);

/** Whether a drawing has an attribute of this name, whatever it says. */
export const isDrawingName = (name: string): boolean => ATTRIBUTES.has(name);

/** Whether a value leads to something that is not in the drawing. */
export const leadsOutside = (name: string, value: string): boolean => (name.endsWith("href") ? !value.trim().startsWith("#") : LOADS.test(value.replaceAll(INNER_URL, "")));

/** Whether a drawing may have this attribute: it has the name, and nothing in the value leads out of the drawing. */
export const isDrawingAttribute = (name: string, value: string): boolean => isDrawingName(name) && !leadsOutside(name, value);
