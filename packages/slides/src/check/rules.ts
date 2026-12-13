import type { LayoutFinding, LaidOut, PastEdges } from "@agentpages/protocol";
import type { SlideArea, SlideSpot } from "../draw/path.js";
import { around, pastOf, pxOf, shared, sizeOf } from "./area.js";
import { coloursBehind, hidesAt } from "./behind.js";
import { hexOf, over, ratioOf } from "./colour.js";
import { isBoxed, ownerOf, type DrawnElement, type WordRun, type Worded } from "./read.js";
import type { Sheet } from "./sheet.js";

/** What is checked: a slide, and its elements in their order. */
export interface Checked {
  sheet: Sheet;
  elements: readonly Worded[];
}

type Check = (checked: Checked) => LayoutFinding[];

const laidOut = ({ id, area: { left, top, width, height } }: DrawnElement): LaidOut => ({
  id,
  box: { x: Math.round(left), y: Math.round(top), width: Math.round(width), height: Math.round(height) },
});

/** A browser lays out in parts of a px, so what differs by less than one is the same. */
const isMore = (px: number): boolean => px > 1;

const TEXTS = new Set(["h1", "h2", "h3", "p", "ul", "ol", "pre", "table"]);

const isText = ({ element }: DrawnElement): boolean => TEXTS.has(element.localName);

const empty: Check = ({ elements }) => elements.filter((one) => isText(one) && !one.hasWords && !isBoxed(one)).map((one) => ({ kind: "empty", elements: [laidOut(one)] }));

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;

const isPinned = ({ position }: CSSStyleDeclaration): boolean => position === "absolute";

const isOffset = ({ left, top, right, bottom }: CSSStyleDeclaration): boolean => [left, top, right, bottom].some((offset) => offset !== "auto" && offset !== "0px");

const hasMarginUnder0 = (style: CSSStyleDeclaration): boolean => SIDES.some((side) => pxOf(style[`margin${side}`]) < 0);

/** Whether something is put past the box that it is in on purpose: by a pin, an offset, a margin under 0 or a turn. */
const isDrawnOut = ({ style }: DrawnElement): boolean => isPinned(style) || isOffset(style) || hasMarginUnder0(style) || style.transform !== "none";

const isTurned = (element: Element | null): boolean => element !== null && (getComputedStyle(element).transform !== "none" || isTurned(element.parentElement));

/** Where the words of an element and the boxes in it are, without those that are put past it on purpose. */
const contentOf = ({ id, runs }: Worded, elements: readonly Worded[]): SlideArea | undefined => {
  const held = elements.filter((one) => ownerOf(one.element.parentElement) === id && !isDrawnOut(one));
  return around([...runs, ...held].map(({ area }) => area));
};

const HOLDERS = new Set([...TEXTS, "div", "shape"]);

const holds = ({ element }: DrawnElement): boolean => HOLDERS.has(element.localName) && element.querySelector(":scope > .missing") === null && !element.matches(".missing") && !isTurned(element);

/** How far words may go past a box that nobody sees before it shows: a quarter of a letter. */
const slackOf = (one: Worded): number => (isBoxed(one) ? 1 : Math.max(1, ...one.runs.map(({ size }) => size / 4)));

const overflow: Check = ({ elements }) =>
  elements.filter(holds).flatMap((one) => {
    const { width, height } = one.area;
    const content = contentOf(one, elements);
    const { left, top, right, bottom } = pastOf(content ?? one.area, one.area);
    if (Math.max(left, top, right, bottom) <= slackOf(one)) return [];
    const size = { width: Math.round(width + Math.max(left, 0) + Math.max(right, 0)), height: Math.round(height + Math.max(top, 0) + Math.max(bottom, 0)) };
    return [{ kind: "overflow", elements: [laidOut(one)], content: size }];
  });

/** Where an element shows: its box, or only its words when the box cannot be seen. */
const shownAreaOf = (one: Worded): SlideArea | undefined => (isBoxed(one) ? one.area : around(one.runs.map(({ area }) => area)));

const DRAWN = new Set(["img", "video", "svg"]);

const isLeaf = (one: DrawnElement, elements: readonly Worded[]): boolean => elements.every(({ element }) => ownerOf(element.parentElement) !== one.id);

const isGone = (area: SlideArea, { canvas }: Sheet): boolean => {
  const seen = shared(area, canvas);
  return seen.width <= 0 || seen.height <= 0;
};

const isPast = (area: SlideArea, { canvas }: Sheet): boolean => Object.values(pastOf(area, canvas)).some(isMore);

/** What of an element is missed where it is off the slide: all of it when some of its words are, and else only when none of it is left. */
const missedOf = (one: Worded, checked: Checked): SlideArea | undefined => {
  if (one.element.localName === "chart") return one.area;
  if (one.runs.length > 0) return one.runs.some(({ area }) => isPast(area, checked.sheet)) ? shownAreaOf(one) : undefined;
  const shows = isBoxed(one) || DRAWN.has(one.element.localName);
  return shows && isLeaf(one, checked.elements) && isGone(one.area, checked.sheet) ? one.area : undefined;
};

const offCanvas: Check = (checked) =>
  checked.elements.flatMap((one) => {
    const area = missedOf(one, checked);
    const past = area && pastOf(area, checked.sheet.canvas);
    const sides: PastEdges = Object.fromEntries(Object.entries(past ?? {}).filter(([, px]) => isMore(px)).map(([side, px]) => [side, Math.round(px)]));
    return Object.keys(sides).length === 0 ? [] : [{ kind: "off_canvas", elements: [laidOut(one)], past: sides }];
  });

const LEAST_SIZE = 24;

const isNote = ({ element }: WordRun): boolean => element.closest("sup, sub") !== null;

const smallText: Check = ({ elements }) =>
  elements.flatMap((one) => {
    const size = Math.floor(Math.min(...one.runs.filter((run) => !isNote(run)).map((run) => run.size)) + 0.01);
    return size < LEAST_SIZE ? [{ kind: "small_text", elements: [laidOut(one)], size, least: LEAST_SIZE }] : [];
  });

const LARGE_SIZE = 44;

const middleOf = ({ left, top, width, height }: SlideArea): SlideSpot => ({ x: left + width / 2, y: top + height / 2 });

interface Seen {
  ratio: number;
  least: number;
  color: string;
  behind: string;
}

/** How well some words stand out from what is behind their middle. Where that is one of several colours, it is the one they stand out from best. */
const seenAs = (run: WordRun, sheet: Sheet): Seen[] => {
  const painted = sheet.at(middleOf(run.area));
  const own = painted.indexOf(run.element);
  const [ink, behind] = [run.ink, own < 0 ? undefined : coloursBehind(painted.slice(own))];
  if (ink === undefined || behind === undefined) return [];
  const least = run.size >= LARGE_SIZE ? 3 : 4.5;
  return behind
    .map((colour) => ({ ratio: ratioOf(over(ink, colour), colour), least, color: hexOf(over(ink, colour)), behind: hexOf(colour) }))
    .toSorted((one, other) => other.ratio - one.ratio)
    .slice(0, 1);
};

const contrast: Check = ({ sheet, elements }) =>
  elements.flatMap((one) => {
    const [worst] = one.runs
      .flatMap((run) => seenAs(run, sheet))
      .filter(({ ratio, least }) => ratio < least)
      .toSorted((a, b) => a.ratio / a.least - b.ratio / b.least);
    return worst === undefined ? [] : [{ kind: "contrast", elements: [laidOut(one)], ...worst, ratio: Math.floor(worst.ratio * 10) / 10 }];
  });

/** How much two things must share on both sides to touch each other. */
const TOUCH = 4;

/** Some spots of an area: its middle, and one near each corner. */
const spotsIn = ({ left, top, width, height }: SlideArea): SlideSpot[] =>
  [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].map(([x = 0, y = 0]) => ({ x: left + width * x, y: top + height * y }));

const isIn = (element: Element, other: Element): boolean => element.contains(other) || other.contains(element);

/** What of some words another element lies on: its words, or anything of it that hides what is under it. */
const clashOf = (run: WordRun, { other, sheet }: { other: Worded; sheet: Sheet }): number => {
  const words = other.runs.map(({ area }) => shared(run.area, area));
  const covered = shared(run.area, other.area);
  const clashes = (area: SlideArea, hides: boolean): boolean =>
    area.width > TOUCH && area.height > TOUCH && spotsIn(area).some((spot) => {
      const painted = sheet.at(spot);
      const [mine, its] = [painted.findIndex((one) => run.of.element.contains(one)), painted.findIndex((one) => other.element.contains(one))];
      return mine >= 0 && its >= 0 && (!hides || (its < mine && hidesAt(painted.slice(0, mine).filter((one) => other.element.contains(one)))));
    });
  const hidden = clashes(covered, true) ? [covered] : [];
  return Math.max(0, ...[...words.filter((area) => clashes(area, false)), ...hidden].map(sizeOf));
};

const pairsOf = <T>(all: readonly T[]): [T, T][] => all.flatMap((one, at) => all.slice(at + 1).map((other): [T, T] => [one, other]));

const overlap: Check = ({ sheet, elements }) =>
  pairsOf(elements)
    .filter(([one, other]) => !isIn(one.element, other.element))
    .flatMap(([one, other]) => {
      const clashes = [...one.runs.map((run) => clashOf(run, { other, sheet })), ...other.runs.map((run) => clashOf(run, { other: one, sheet }))];
      const area = Math.round(Math.max(0, ...clashes));
      return area === 0 ? [] : [{ kind: "overlap", elements: [laidOut(one), laidOut(other)], area }];
    });

const CHECKS: readonly Check[] = [offCanvas, overflow, overlap, contrast, smallText, empty];

/** Everything that looks wrong on a slide, the worst kinds first. */
export const faultsOf = (checked: Checked): LayoutFinding[] => CHECKS.flatMap((check) => check(checked));
