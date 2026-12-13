import { type Colour, coloursIn, hexOf, over } from "./colour.js";

/** What is seen of an element at a spot: one of some colours. Undefined when that cannot be told, as of a picture. */
type Layer = Colour[] | undefined;

const PICTURES = new Set(["img", "video", "image", "use"]);

const faded = ({ rgb, alpha }: Colour, opacity: number): Colour => ({ rgb, alpha: alpha * opacity });

/** How much is seen of an element by its own opacity and that of all it is in. */
export const opacityOf = (element: Element): number => {
  const own = Number(getComputedStyle(element).opacity);
  return element.parentElement === null ? own : own * opacityOf(element.parentElement);
};

const isPlain = ({ mixBlendMode, filter }: CSSStyleDeclaration): boolean => mixBlendMode === "normal" && filter === "none";

const CLEAR: Colour = { rgb: [0, 0, 0], alpha: 0 };

/** The fill of a part of a drawing. It may be a gradient of the drawing, which has no one colour. */
const fillOf = ({ fill, fillOpacity }: CSSStyleDeclaration): Layer => {
  if (fill === "none") return [CLEAR];
  const colours = coloursIn(fill).map((colour) => faded(colour, Number(fillOpacity)));
  return colours.length > 0 ? colours : undefined;
};

/** The colours of the gradients of an element. Those that leave a part of it free may not be there at all. */
const gradientOf = ({ backgroundImage, backgroundSize }: CSSStyleDeclaration): Colour[] => (/^auto(?:, auto)*$/u.test(backgroundSize) ? coloursIn(backgroundImage) : [CLEAR, ...coloursIn(backgroundImage)]);

const FILLED = new Set(["path", "rect", "circle", "ellipse", "polygon", "polyline"]);

/** The layers of an element, the lower first. */
const layersOf = (element: Element): Layer[] => {
  const style = getComputedStyle(element);
  if (PICTURES.has(element.localName) || !isPlain(style)) return [undefined];
  const layers = FILLED.has(element.localName) ? [fillOf(style)] : [coloursIn(style.backgroundColor), gradientOf(style)];
  return layers.map((layer) => layer?.map((colour) => faded(colour, opacityOf(element))));
};

const distinct = (colours: readonly Colour[]): Colour[] => [...new Map(colours.map((colour) => [hexOf(colour), colour])).values()];

/** Puts the colours that a layer may have over each of those that may be under it. */
const laidOver = (under: readonly Colour[], layer: readonly Colour[]): Colour[] => (layer.length === 0 ? [...under] : distinct(layer.flatMap((colour) => under.map((one) => over(colour, one)))));

const PAPER: Colour = { rgb: [255, 255, 255], alpha: 1 };

/** The colours that may be behind something, from what is painted there, the upper first. Undefined when that cannot be told. */
export const coloursBehind = (painted: readonly Element[]): Colour[] | undefined => {
  let seen: Colour[] = [PAPER];
  for (const layer of painted.toReversed().flatMap(layersOf)) {
    if (layer === undefined) return undefined;
    seen = laidOver(seen, layer);
  }
  return seen;
};

const HALF = 0.5;

/** Whether some painted elements of one thing hide what is under them, or let most of it be seen. */
export const hidesAt = (painted: readonly Element[]): boolean => painted.some((element) => layersOf(element).some((layer) => layer === undefined || (layer.length > 0 && layer.every(({ alpha }) => alpha > HALF))));
