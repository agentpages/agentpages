import type { Style } from "@agentpages/deck";

/** Gives an element a look. Each value has the form that the model allows, so none of them leads anywhere. */
export const dress = <E extends HTMLElement | SVGElement>(element: E, look: Style): E => {
  for (const [name, value] of Object.entries(look)) element.style.setProperty(name, value);
  return element;
};
