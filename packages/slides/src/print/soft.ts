import { make, makeSvg } from "@agentpages/parts";
import { opacityOf } from "../check/behind.js";
import { type Colour, coloursIn, hexOf, over } from "../check/colour.js";
import { isBlended } from "../check/read.js";
import { flatten } from "./flat.js";

/** Changes nothing of what an element looks like, and has Chromium put it into a PDF as a picture. */
const AS_PICTURE = "opacity(1)";

/** A soft shadow as a browser computes it: its colour, its place, and how far it is blurred. */
const SOFT = /rgba?\([^)]*\) \S+px \S+px (?!0px)/u;

/** A colour that shows what is behind it. */
const CLEAR = /rgba\([^)]*\)/gu;

const PAPER: Colour = { rgb: [255, 255, 255], alpha: 1 };

const PLACE = ["width", "height", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"] as const;

const FADE = ["backgroundImage", "backgroundPosition", "backgroundSize", "backgroundRepeat"] as const;

const isPicture = (element: Element | null): boolean => element !== null && (getComputedStyle(element).filter !== "none" || isPicture(element.parentElement));

const isGrouped = (element: Element): boolean => opacityOf(element) < 1 || isBlended(element);

const isFading = (element: Element): boolean => {
  const { backgroundImage } = getComputedStyle(element);
  return backgroundImage !== "none" && (isGrouped(element) || coloursIn(backgroundImage).some(({ alpha }) => alpha < 1));
};

/** Writes a gradient with the colours that it has over the one that it lies on. */
const mix = (element: HTMLElement): void => {
  const { backgroundImage, backgroundColor } = getComputedStyle(element);
  const [below = PAPER] = coloursIn(backgroundColor).map((own) => over(own, PAPER));
  element.style.backgroundImage = backgroundImage.replaceAll(CLEAR, (text) => String(coloursIn(text).map((colour) => hexOf(over(colour, below)))));
};

/** An empty layer under what an element holds, with some of its look. The slide is parsed again to print it, so its tag is one that may be in there. */
const layerOf = (element: Element, names: readonly (typeof FADE[number] | "boxShadow")[]): HTMLElement => {
  const [layer, look] = [make(element.matches("table") ? "caption" : "span", { attributes: { class: "behind", "aria-hidden": "true" } }), getComputedStyle(element)];
  layer.style.cssText = `inset:0px auto auto 0px;border:0px solid transparent;background-clip:padding-box;filter:${AS_PICTURE}`;
  for (const name of [...PLACE, ...names]) layer.style[name] = look[name];
  return layer;
};

/** Puts a layer where its element is, whichever box it is placed in. */
const putUnder = (element: HTMLElement, layer: HTMLElement): void => {
  element.style.isolation = "isolate";
  element.prepend(layer);
  const [left, top] = layer.offsetParent === element ? [-element.clientLeft, -element.clientTop] : [element.offsetLeft, element.offsetTop];
  [layer.style.left, layer.style.top] = [`${String(left - layer.offsetLeft)}px`, `${String(top - layer.offsetTop)}px`];
};

const softenShadow = (element: HTMLElement): void => {
  const layer = layerOf(element, ["boxShadow"]);
  element.style.boxShadow = "none";
  putUnder(element, layer);
};

const softenDrawingShadow = (drawing: SVGElement): void => {
  const { parentElement } = drawing;
  if (parentElement === null) return;
  const layer = layerOf(drawing, ["boxShadow"]);
  drawing.style.boxShadow = "none";
  parentElement.style.isolation = "isolate";
  drawing.before(layer);
  const [at, from] = [drawing.getBoundingClientRect(), layer.getBoundingClientRect()];
  [layer.style.left, layer.style.top] = [`${String(at.left - from.left)}px`, `${String(at.top - from.top)}px`];
};

const softenFade = (element: HTMLElement): void => {
  const layer = layerOf(element, FADE);
  element.style.backgroundImage = "none";
  putUnder(element, layer);
};

const isInline = (element: Element): boolean => getComputedStyle(element).display === "inline";

/** The text that some words are in, which is a line or more of its own. */
const textOf = (element: HTMLElement): HTMLElement => {
  const { parentElement } = element;
  return parentElement && isInline(element) ? textOf(parentElement) : element;
};

const hasWords = ({ childNodes }: Element): boolean => [...childNodes].some((node) => node instanceof Text);

/** The texts of which some words have a soft shadow. */
const shadowed = (elements: readonly HTMLElement[]): Set<HTMLElement> =>
  new Set(elements.filter((element) => hasWords(element) && SOFT.test(getComputedStyle(element).textShadow)).map(textOf));

/** Words once more, of which only the shadow shows. */
const shadowOf = (words: readonly Node[]): HTMLElement => {
  const shadow = make("span", { attributes: { class: "behind", "aria-hidden": "true" }, children: words.map((node) => node.cloneNode(true)) });
  shadow.style.cssText = `-webkit-text-fill-color:transparent;filter:${AS_PICTURE}`;
  for (const one of shadow.querySelectorAll<HTMLElement>("*")) {
    one.removeAttribute("href");
    one.style.background = "none";
  }
  return shadow;
};

/** Puts the words of a text over their own shadow. A list in it is a text of its own. */
const softenWords = (text: HTMLElement): void => {
  const words = [...text.childNodes].filter((node) => !(node instanceof HTMLElement && node.matches("ul, ol")));
  const shadow = shadowOf(words);
  shadow.style.textShadow = getComputedStyle(text).textShadow;
  const lines = make("span", { children: [shadow, ...words] });
  lines.style.cssText = "display:block;position:relative;isolation:isolate;text-shadow:none";
  for (const one of lines.querySelectorAll<HTMLElement>(":scope > :not(.behind), :scope > :not(.behind) *")) one.style.textShadow = "none";
  text.prepend(lines);
};

const SHAPES = "path, rect, circle, ellipse, polygon, polyline";

/** Words that a gradient fills are a picture, with the same words over it that can be selected and not be seen. */
const softenFilled = (words: SVGElement): void => {
  words.before(makeSvg("g", { attributes: { style: `filter:${AS_PICTURE}` }, children: [words.cloneNode(true)] }));
  words.style.fill = "rgba(0, 0, 0, 0.004)";
  words.style.stroke = "none";
};

const isFilledByAnother = (shape: Element): boolean => {
  const { fill, stroke, mask } = getComputedStyle(shape);
  return [fill, stroke, mask].some((value) => value.includes("url("));
};

const asPictures = (elements: readonly (HTMLElement | SVGElement)[]): void => {
  for (const one of elements) one.style.filter = AS_PICTURE;
};

const hasSoftShadow = (element: Element): boolean => SOFT.test(getComputedStyle(element).boxShadow);

/** A picture or a gradient of a background. */
const LAYER = /(?:gradient|url)\(/gu;

/** Whether a gradient lies on one colour, so that it has the same colours wherever its element is. */
const isSolid = (element: HTMLElement, section: HTMLElement): boolean =>
  !isGrouped(element) && [...getComputedStyle(element).backgroundImage.matchAll(LAYER)].length === 1 && (element === section || coloursIn(getComputedStyle(element).backgroundColor).filter(({ alpha }) => alpha === 1).length === 1);

const softenDrawings = (section: HTMLElement): void => {
  for (const one of [...section.querySelectorAll<SVGElement>("svg")].filter((svg) => !isPicture(svg) && hasSoftShadow(svg))) softenDrawingShadow(one);
  asPictures([...section.querySelectorAll<SVGElement>(SHAPES)].filter(isFilledByAnother));
  for (const one of [...section.querySelectorAll<SVGElement>("text")].filter(isFilledByAnother)) softenFilled(one);
};

/**
 * Has a slide print its soft shadows and the fills that fade as pictures, and its words as words. Programs that draw a PDF
 * with macOS, such as Preview, show such a shadow or fill as a plain box where Chromium writes it as a drawing.
 */
export const soften = async (section: HTMLElement): Promise<void> => {
  const elements = [section, ...section.querySelectorAll<HTMLElement>("*")].filter((one) => one instanceof HTMLElement && !isPicture(one));
  const boxes = elements.filter((one) => !isInline(one) && !one.matches("img, video"));
  const [shadows, fades, texts] = [boxes.filter(hasSoftShadow), boxes.filter(isFading), shadowed(elements)];
  const solid = fades.filter((one) => isSolid(one, section));
  asPictures([...section.querySelectorAll<HTMLElement>("img, video")].filter(hasSoftShadow));
  softenDrawings(section);
  for (const one of texts) softenWords(one);
  for (const one of fades.filter((fade) => fade !== section && !solid.includes(fade))) softenFade(one);
  for (const one of solid) mix(one);
  for (const one of shadows) softenShadow(one);
  if (fades.includes(section) && !solid.includes(section)) await flatten(section);
};
