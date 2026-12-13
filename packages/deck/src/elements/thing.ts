import type { NewThing } from "../edit/ops.js";
import type { SlideElement } from "./elements.js";

/** The entries that name some styles of the theme. */
export const classEntries = (classes: readonly string[]): Record<string, true> => Object.fromEntries(classes.map((id) => [`class/${id}`, true]));

/** An element with all that it holds, as an insert takes it. */
export const thingOf = ({ id, kind, classes, style, attributes, children }: SlideElement): NewThing => ({
  id,
  kind,
  set: { ...classEntries(classes), ...style, ...attributes },
  holds: children.map(thingOf),
});
