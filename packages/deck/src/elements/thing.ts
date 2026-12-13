import type { NewThing } from "@agentpages/things";
import type { SlideElement } from "./elements.js";

/** What a look and its attributes are read from. */
export type Looking = Pick<SlideElement, "classes" | "style"> & { attributes: object };

/** All that an element or a slide has, as the model keeps it. */
export const propertiesOf = ({ classes, style, attributes }: Looking): Record<string, unknown> => {
  const named = classes.map((id): [string, true] => [`class/${id}`, true]);
  return Object.assign(Object.fromEntries(named), style, attributes);
};

/** An element with all that it holds, as an insert takes it. */
export const thingOf = (element: SlideElement): NewThing => ({ id: element.id, kind: element.kind, set: propertiesOf(element), holds: element.children.map(thingOf) });
