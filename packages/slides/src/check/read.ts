import type { Area } from "@agentpages/parts";
import { pxOf } from "./area.js";
import { opacityOf } from "./behind.js";
import { type Colour, coloursIn } from "./colour.js";
import type { Sheet } from "./sheet.js";

/** Some words on one line in one look. */
export interface WordRun {
  /** As high as the letters are, not as the line. */
  area: Area;
  /** The size of the font in px. */
  size: number;
  /** The colour of the words, if they have one. */
  ink: Colour | undefined;
  /** What the words stand in, which has their look. */
  element: Element;
  /** The element of the slide that they are of. */
  of: SlideDrawn;
}

/** An element of a slide, where it is drawn. */
export interface SlideDrawn {
  id: string;
  element: Element;
  area: Area;
  style: CSSStyleDeclaration;
}

/** An element of a slide with the words that are its own. */
export interface Worded extends SlideDrawn {
  hasWords: boolean;
  /** Its words that are there to be read. */
  runs: WordRun[];
}

const ID = "data-element";

/** Some words, and what they stand in, which has their look. */
interface Words {
  words: Text;
  holder: Element;
}

const isWords = (node: Node): node is Text => node instanceof Text && node.data.trim() !== "";

/** The words in an element that are of no other element of the slide, and that stand in for nothing else. */
const wordsIn = (element: Element): Words[] =>
  [element, ...element.querySelectorAll("*")]
    .filter((holder) => holder.closest(`[${ID}]`) === element && holder.closest(".missing") === null)
    .flatMap((holder) => [...holder.childNodes].filter(isWords).map((words) => ({ words, holder })));

/** How much larger a drawing is shown than it says. */
const zoomOf = (element: Element, sheet: Sheet): number => {
  const matrix = element instanceof SVGGraphicsElement ? element.getScreenCTM() : null;
  if (matrix === null) return 1;
  return Math.hypot(matrix.a, matrix.b) / (sheet.section.getBoundingClientRect().width / sheet.canvas.width);
};

/** How high a capital is, as a share of the size of a font. */
const CAPITAL = 0.7;

/** A line of words without the space over and under its letters, which a browser counts to it. One that does not lie flat is left as it is. */
const lettersIn = (line: Area, size: number): Area => {
  const letters = size * CAPITAL;
  return line.height >= size * 2 ? line : { ...line, top: line.top + (line.height - letters) / 2, height: letters };
};

/** From this font size in px, words are set to be looked at as much as to be read. */
export const HUGE_SIZE = 150;

/** Whether an element, or what it is in, blends with what is behind it. */
export const isBlended = (element: Element | null): boolean => element !== null && (getComputedStyle(element).mixBlendMode !== "normal" || isBlended(element.parentElement));

/** Whether some words are there to be looked at and not to be read: they blend with what is behind them, or are huge and faint. */
const isDecoration = ({ element, size, ink }: WordRun): boolean => isBlended(element) || (size >= HUGE_SIZE && ink !== undefined && ink.alpha <= 0.5);

const inkOf = (element: Element): Colour | undefined => {
  const { color, fill } = getComputedStyle(element);
  const [colour] = coloursIn(element instanceof SVGElement ? fill : color);
  return colour && { ...colour, alpha: colour.alpha * opacityOf(element) };
};

const runsOf = ({ words, holder: element }: Words, { sheet, of }: { sheet: Sheet; of: SlideDrawn }): WordRun[] => {
  const range = document.createRange();
  range.selectNodeContents(words);
  const [size, ink] = [pxOf(getComputedStyle(element).fontSize) * zoomOf(element, sheet), inkOf(element)];
  return [...range.getClientRects()].map((line) => ({ area: lettersIn(sheet.areaOf(line), size), size, ink, element, of }));
};

const placed = (element: Element, sheet: Sheet): Worded => {
  const of = { id: String(element.getAttribute(ID)), element, area: sheet.areaOf(element.getBoundingClientRect()), style: getComputedStyle(element) };
  const words = wordsIn(element);
  return { ...of, hasWords: words.length > 0, runs: words.flatMap((one) => runsOf(one, { sheet, of })).filter((run) => !isDecoration(run)) };
};

/** Every element of a slide, in the order of the slide. */
export const elementsIn = (sheet: Sheet): Worded[] => [...sheet.section.querySelectorAll(`[${ID}]`)].map((element) => placed(element, sheet));

/** The elements that an element holds, without those that are in one of them. */
export const heldBy = ({ element }: SlideDrawn, elements: readonly Worded[]): Worded[] => {
  const inside = elements.filter((one) => one.element !== element && element.contains(one.element));
  return inside.filter((one) => !inside.some((holder) => holder !== one && holder.element.contains(one.element)));
};

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;

/** Whether an element shows where its box is. */
export const isBoxed = ({ element, style }: SlideDrawn): boolean =>
  element.querySelector(":scope > .behind") !== null ||
  coloursIn(`${style.backgroundImage} ${style.backgroundColor}`).some(({ alpha }) => alpha > 0) ||
  SIDES.some((side) => pxOf(style[`border${side}Width`]) > 0);
