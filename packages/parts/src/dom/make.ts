type Attributes = Record<string, string | number | undefined>;

interface Made {
  attributes?: Attributes;
  children?: (Node | string)[];
}

const filled = <E extends Element>(element: E, { attributes = {}, children = [] }: Made): E => {
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
};

/** An element of HTML. An attribute that is undefined is left out. */
export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, made: Made = {}): HTMLElementTagNameMap[K] => filled(document.createElement(tag), made);

/** An element of HTML with a name that HTML does not know. */
export const makeNamed = (name: string, made: Made = {}): HTMLElement => filled(document.createElement(name), made);

/** An element of SVG. */
export const makeSvg = <K extends keyof SVGElementTagNameMap>(tag: K, made: Made = {}): SVGElementTagNameMap[K] => filled(document.createElementNS("http://www.w3.org/2000/svg", tag), made);
