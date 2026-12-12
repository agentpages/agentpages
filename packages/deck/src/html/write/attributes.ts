import type { SlideElement } from "../../elements/elements.js";
import type { ElementAttributes, LineEnd } from "../../properties/attributes.js";
import type { Attributes } from "./tags.js";

const endText = (end: LineEnd | undefined): string | undefined => {
  if (end === undefined) return undefined;
  if ("x" in end) return `${String(end.x)},${String(end.y)}`;
  return end.side === undefined ? end.element : `${end.element}.${end.side}`;
};

const flagText = (flag: boolean | undefined): string | undefined => (flag === false ? "false" : flag && "");

const fileText = (id: string | undefined): string | undefined => (id === undefined ? undefined : `file:${id}`);

/** What a chart says of itself in its line of JSON. */
const IN_CHART: ReadonlySet<string> = new Set(["mark", "x", "y", "title", "stacked", "range", "colors", "labels", "axis", "unit", "highlight"]);

/** The first line of a chart. */
export const chartJson = (attributes: ElementAttributes): string => JSON.stringify(Object.fromEntries(Object.entries(attributes).filter(([name]) => IN_CHART.has(name))));

/** The attributes of an element as HTML has them. A picture that says nothing has an empty `alt`. */
export const attributesText = ({ kind, attributes }: SlideElement): Attributes => {
  const { tag: _, file, poster, shape, from, to, alt, sound, loop, locked, step, start, route, head, page, enter, lang, dir } = attributes;
  const crops = Object.fromEntries((["crop-top", "crop-right", "crop-bottom", "crop-left"] as const).map((name) => [name, attributes[name]]));
  return {
    src: fileText(file),
    poster: fileText(poster),
    kind: shape,
    from: endText(from),
    to: endText(to),
    page,
    route,
    head,
    start,
    sound: flagText(sound),
    loop: flagText(loop),
    ...(kind === "drawing" ? { "aria-label": alt } : { alt: alt ?? (kind === "picture" ? "" : undefined) }),
    ...crops,
    step: step === undefined ? undefined : String(step),
    enter,
    locked: flagText(locked),
    lang,
    dir,
  };
};
