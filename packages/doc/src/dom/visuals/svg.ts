const SVG = "http://www.w3.org/2000/svg";

/** An SVG element with its attributes. */
export const svgElement = (name: string, attrs: Record<string, string | number> = {}): SVGElement => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
  return element;
};

/** An SVG element that holds words, or other elements. */
export const svgHolding = (name: string, { attrs = {}, children }: { attrs?: Record<string, string | number>; children: (Node | string)[] }): SVGElement => {
  const element = svgElement(name, attrs);
  element.append(...children);
  return element;
};
