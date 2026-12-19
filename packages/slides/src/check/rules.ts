import type { AtEdges, LayoutFinding, LaidOut } from "@agentpages/protocol";
import { type Area, aroundAll, middleOf } from "@agentpages/parts";
import { around, pastOf, pxOf, shared } from "./area.js";
import { coloursBehind, hidesAt } from "./behind.js";
import { hexOf, over, ratioOf } from "./colour.js";
import { heldBy, HUGE_SIZE, isBoxed, type SlideDrawn, type WordRun, type Worded } from "./read.js";
import type { Sheet } from "./sheet.js";

/** What is checked: a slide, and its elements in their order. */
export interface Checked {
  sheet: Sheet;
  elements: readonly Worded[];
}

type Check = (checked: Checked) => LayoutFinding[];

const laidOut = ({ id, area: { left, top, width, height } }: SlideDrawn): LaidOut => ({
  id,
  box: { x: Math.round(left), y: Math.round(top), width: Math.round(width), height: Math.round(height) },
});

/** A browser lays out in parts of a px, so what differs by less than one is the same. */
const isMore = (px: number): boolean => px > 1;

const TEXTS = new Set(["h1", "h2", "h3", "p", "ul", "ol", "pre", "table"]);

const isText = ({ element }: SlideDrawn): boolean => TEXTS.has(element.localName);

const empty: Check = ({ elements }) => elements.filter((one) => isText(one) && !one.hasWords && !isBoxed(one)).map((one) => ({ kind: "empty", elements: [laidOut(one)] }));

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;

const isPinned = ({ position }: CSSStyleDeclaration): boolean => position === "absolute";

const isOffset = ({ left, top, right, bottom }: CSSStyleDeclaration): boolean => [left, top, right, bottom].some((offset) => offset !== "auto" && offset !== "0px");

const hasMarginUnder0 = (style: CSSStyleDeclaration): boolean => SIDES.some((side) => pxOf(style[`margin${side}`]) < 0);

/** Whether something is put past the box that it is in on purpose: by a pin, an offset, a margin under 0 or a turn. */
const isDrawnOut = ({ style }: SlideDrawn): boolean => isPinned(style) || isOffset(style) || hasMarginUnder0(style) || style.transform !== "none";

const isTurned = (element: Element | null): boolean => element !== null && (getComputedStyle(element).transform !== "none" || isTurned(element.parentElement));

/** Where the words of an element and the boxes in it are, without those that are put past it on purpose. */
const contentOf = (one: Worded, elements: readonly Worded[]): Area | undefined => {
  const held = heldBy(one, elements).filter((inner) => !isDrawnOut(inner));
  return around([...one.runs, ...held].map(({ area }) => area));
};

const HOLDERS = new Set([...TEXTS, "div", "shape"]);

const holds = ({ element }: SlideDrawn): boolean => HOLDERS.has(element.localName) && !element.matches(".missing") && !isTurned(element);

/** How far words may go past a box that nobody sees before it shows: a quarter of a letter. */
const slackOf = (one: Worded): number => (isBoxed(one) ? 1 : Math.max(1, ...one.runs.map(({ size }) => size / 4)));

const overflow: Check = ({ elements }) =>
  elements.filter(holds).flatMap((one) => {
    const content = contentOf(one, elements) ?? one.area;
    if (Math.max(...Object.values(pastOf(content, one.area))) <= slackOf(one)) return [];
    const { width, height } = aroundAll([content, one.area]);
    return [{ kind: "overflow", elements: [laidOut(one)], content: { width: Math.round(width), height: Math.round(height) } }];
  });

/** Where an element shows: its box, or only its words when the box cannot be seen. */
const shownAreaOf = (one: Worded): Area | undefined => (isBoxed(one) ? one.area : around(one.runs.map(({ area }) => area)));

const DRAWN = new Set(["img", "video", "svg"]);

const isGone = (area: Area, { canvas }: Sheet): boolean => {
  const seen = shared(area, canvas);
  return seen.width <= 0 || seen.height <= 0;
};

const isPast = (area: Area, { canvas }: Sheet): boolean => Object.values(pastOf(area, canvas)).some(isMore);

/** What of an element is missed where it is off the slide: all of it when some of its words are, and else only when none of it is left. */
const missedOf = (one: Worded, checked: Checked): Area | undefined => {
  if (one.element.localName === "chart") return one.area;
  if (one.runs.length > 0) return one.runs.some(({ area }) => isPast(area, checked.sheet)) ? shownAreaOf(one) : undefined;
  const shows = isBoxed(one) || DRAWN.has(one.element.localName);
  return shows && heldBy(one, checked.elements).length === 0 && isGone(one.area, checked.sheet) ? one.area : undefined;
};

/** The distances to the edges of which something is to be said, in whole px. */
const atEdges = (edges: Readonly<Record<string, number>>, isSaid: (px: number) => boolean): AtEdges =>
  Object.fromEntries(Object.entries(edges).filter(([, px]) => isSaid(px)).map(([side, px]) => [side, Math.max(0, Math.round(px))]));

const offCanvas: Check = (checked) =>
  checked.elements.flatMap((one) => {
    const area = missedOf(one, checked);
    const past = area && pastOf(area, checked.sheet.canvas);
    const sides = atEdges(past ?? {}, isMore);
    return Object.keys(sides).length === 0 ? [] : [{ kind: "off_canvas", elements: [laidOut(one)], past: sides }];
  });

/** Less room than this to an edge, in px, is no margin that somebody chose. */
const LEAST_ROOM = 16;

const nearEdge: Check = ({ sheet, elements }) =>
  elements.flatMap((one) => {
    const words = around(one.runs.filter(({ size }) => size < HUGE_SIZE).map(({ area }) => area));
    if (words === undefined || one.runs.some(({ area }) => isPast(area, sheet))) return [];
    const gap = atEdges(pastOf(sheet.canvas, words), (px) => px < LEAST_ROOM);
    return Object.keys(gap).length === 0 ? [] : [{ kind: "near_edge", elements: [laidOut(one)], gap }];
  });

const LEAST_SIZE = 24;

const isNote = ({ element }: WordRun): boolean => element.closest("sup, sub") !== null;

const smallText: Check = ({ elements }) =>
  elements.flatMap((one) => {
    const size = Math.floor(Math.min(...one.runs.filter((run) => !isNote(run)).map((run) => run.size)) + 0.01);
    return size < LEAST_SIZE ? [{ kind: "small_text", elements: [laidOut(one)], size, least: LEAST_SIZE }] : [];
  });

const LARGE_SIZE = 44;

interface Seen {
  ratio: number;
  least: number;
  color: string;
  behind: string;
}

/** How badly some words stand out from what is behind their middle, if they do. Where that is one of several colours, it is the one they stand out from best. */
const seenAs = (run: WordRun, sheet: Sheet): Seen[] => {
  const painted = sheet.at(middleOf(run.area));
  const own = painted.indexOf(run.element);
  const { ink, behind } = { ink: run.ink, behind: own < 0 ? undefined : coloursBehind(painted.slice(own)) };
  if (ink === undefined || behind === undefined) return [];
  const least = run.size >= LARGE_SIZE ? 3 : 4.5;
  return behind
    .map((colour) => ({ ratio: Math.floor(ratioOf(over(ink, colour), colour) * 10) / 10, least, color: hexOf(over(ink, colour)), behind: hexOf(colour) }))
    .toSorted((one, other) => other.ratio - one.ratio)
    .slice(0, 1)
    .filter(({ ratio }) => ratio < least);
};

const contrast: Check = ({ sheet, elements }) =>
  elements.flatMap((one) => {
    const [worst] = one.runs
      .flatMap((run) => seenAs(run, sheet))
      .toSorted((a, b) => a.ratio / a.least - b.ratio / b.least);
    return worst === undefined ? [] : [{ kind: "contrast", elements: [laidOut(one)], ...worst }];
  });

/** How much two things must share on both sides to touch each other. */
const TOUCH = 4;

const clashIn = ({ width, height }: Area): number => (width > TOUCH && height > TOUCH ? width * height : 0);

/** How much of some words lies on those of another element, or under something of it that hides them. */
const clashOf = (run: WordRun, { other, sheet }: { other: Worded; sheet: Sheet }): number => {
  const covered = shared(run.area, other.area);
  const painted = sheet.at(middleOf(covered));
  const above = painted.slice(0, Math.max(0, painted.findIndex((one) => run.of.element.contains(one)))).filter((one) => other.element.contains(one));
  return Math.max(hidesAt(above) ? clashIn(covered) : 0, ...other.runs.map(({ area }) => clashIn(shared(run.area, area))));
};

const pairsOf = <T>(all: readonly T[]): [T, T][] => all.flatMap((one, at) => all.slice(at + 1).map((other): [T, T] => [one, other]));

const overlap: Check = ({ sheet, elements }) =>
  pairsOf(elements)
    .flatMap(([one, other]) => {
      const clashes = [...one.runs.map((run) => clashOf(run, { other, sheet })), ...other.runs.map((run) => clashOf(run, { other: one, sheet }))];
      const area = Math.round(Math.max(0, ...clashes));
      return area === 0 ? [] : [{ kind: "overlap", elements: [laidOut(one), laidOut(other)], area }];
    });

/** How much is between words that are beside each other on one line and read as one word. */
const gapOf = (one: WordRun, other: WordRun): number[] => {
  const { width, height } = shared(one.area, other.area);
  const isOneLine = height > Math.min(one.area.height, other.area.height) / 2;
  return isOneLine && width <= TOUCH && -width < Math.min(one.size, other.size) / 4 ? [Math.max(0, -width)] : [];
};

const touching: Check = ({ elements }) =>
  pairsOf(elements.filter(({ element }) => !isTurned(element)))
    .flatMap(([one, other]) => {
      const gaps = one.runs.flatMap((run) => other.runs.flatMap((another) => gapOf(run, another)));
      return gaps.length === 0 ? [] : [{ kind: "touching", elements: [laidOut(one), laidOut(other)], gap: Math.round(Math.min(...gaps)) }];
    });

const CHECKS: readonly Check[] = [offCanvas, nearEdge, overflow, overlap, touching, contrast, smallText, empty];

/** Everything that looks wrong on a slide, the worst kinds first. */
export const faultsOf = (checked: Checked): LayoutFinding[] => CHECKS.flatMap((check) => check(checked));
