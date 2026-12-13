import type { SlideArea } from "../draw/path.js";
import { pxOf } from "./area.js";
import { opacityOf } from "./behind.js";
import { type Colour, coloursIn } from "./colour.js";
import type { Sheet } from "./sheet.js";

/** Some words on one line in one look. */
export interface WordRun {
  /** As high as the letters are, not as the line. */
  area: SlideArea;
  /** The size of the font in px. */
  size: number;
  /** The colour of the words, if they have one. */
  ink: Colour | undefined;
  /** What the words stand in, which has their look. */
  element: Element;
  /** The element of the slide that they are of. */
  of: DrawnElement;
}

/** An element of a slide, where it is drawn. */
export interface DrawnElement {
  id: string;
  element: Element;
  area: SlideArea;
  style: CSSStyleDeclaration;
}

/** An element of a slide with the words that are its own. */
export interface Worded extends DrawnElement {
  hasWords: boolean;
  /** Its words that are there to be read. */
  runs: WordRun[];
}

const ID = "data-element";

/** The id of the element of the slide that something is drawn for. */
export const ownerOf = (element: Element | null): string | undefined => element?.closest(`[${ID}]`)?.getAttribute(ID) ?? undefined;

/** The words in an element that are of no other element of the slide, and that stand in for nothing else. */
const wordsIn = (element: Element): Text[] => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const words: Text[] = [];
  while (walker.nextNode() !== null) {
    const node = walker.currentNode;
    if (node instanceof Text && node.data.trim() !== "" && node.parentElement?.closest(`[${ID}]`) === element) words.push(node);
  }
  return words.filter(({ parentElement }) => parentElement?.closest(".missing") === null);
};

/** How much larger a drawing is shown than it says. */
const zoomOf = (element: Element, sheet: Sheet): number => {
  const matrix = element instanceof SVGGraphicsElement ? element.getScreenCTM() : null;
  if (matrix === null) return 1;
  return Math.hypot(matrix.a, matrix.b) / (sheet.section.getBoundingClientRect().width / sheet.canvas.width);
};

/** How high a capital is, as a share of the size of a font. */
const CAPITAL = 0.7;

/** A line of words without the space around its letters, which a browser counts to it. One that does not lie flat is left as it is. */
const lettersIn = ({ left, top, width, height }: SlideArea, size: number): SlideArea => {
  const [letters, isFlat] = [size * CAPITAL, height <= size * 2];
  if (isFlat) return { left, top: top + (height - letters) / 2, width, height: letters };
  return width <= size * 2 ? { left: left + (width - letters) / 2, top, width: letters, height } : { left, top, width, height };
};

const GHOST_SIZE = 150;

const isBlended = (element: Element | null): boolean => element !== null && (getComputedStyle(element).mixBlendMode !== "normal" || isBlended(element.parentElement));

/** Whether some words are there to be looked at and not to be read: they blend with what is behind them, or are huge and faint. */
const isDecoration = ({ element, size, ink }: WordRun): boolean => isBlended(element) || (size >= GHOST_SIZE && ink !== undefined && ink.alpha <= 0.5);

const inkOf = (element: Element): Colour | undefined => {
  const { color, fill } = getComputedStyle(element);
  const [colour] = coloursIn(element instanceof SVGElement ? fill : color);
  return colour && { ...colour, alpha: colour.alpha * opacityOf(element) };
};

const runsOf = (words: Text, { sheet, of }: { sheet: Sheet; of: DrawnElement }): WordRun[] => {
  const element = words.parentElement ?? of.element;
  const range = document.createRange();
  range.selectNodeContents(words);
  const [size, ink] = [pxOf(getComputedStyle(element).fontSize) * zoomOf(element, sheet), inkOf(element)];
  return [...range.getClientRects()].filter(({ width }) => width > 0).map((line) => ({ area: lettersIn(sheet.areaOf(line), size), size, ink, element, of }));
};

const placed = (element: Element, sheet: Sheet): Worded => {
  const of = { id: ownerOf(element) ?? "", element, area: sheet.areaOf(element.getBoundingClientRect()), style: getComputedStyle(element) };
  const words = wordsIn(element);
  return { ...of, hasWords: words.length > 0, runs: words.flatMap((one) => runsOf(one, { sheet, of })).filter((run) => !isDecoration(run)) };
};

/** Every element of a slide, in the order of the slide. */
export const elementsIn = (sheet: Sheet): Worded[] => [...sheet.section.querySelectorAll(`[${ID}]`)].map((element) => placed(element, sheet));

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;

/** Whether an element shows where its box is. */
export const isBoxed = ({ element, style }: DrawnElement): boolean =>
  element.querySelector(":scope > .behind") !== null ||
  style.backgroundImage !== "none" ||
  coloursIn(style.backgroundColor).some(({ alpha }) => alpha > 0) ||
  SIDES.some((side) => pxOf(style[`border${side}Width`]) > 0);
