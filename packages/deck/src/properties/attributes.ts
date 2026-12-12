import { DESCRIPTION_PATTERN, ID_PATTERN, NAME_PATTERN, UUID_PATTERN } from "@agentpages/protocol";
import { FLAG, listOf, matching, oneOf, type Rule, wholeFrom, written } from "./rule.js";
import { COLOURS } from "./values.js";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const SIDES = ["top", "right", "bottom", "left"] as const;

/** What an end of a line is at: an element, whose side it keeps to when it names one, or a point of the slide in px. */
export type LineEnd = { element: string; side?: (typeof SIDES)[number] } | { x: number; y: number };

const isPoint = (value: Record<string, unknown>): boolean => Object.keys(value).length === 2 && Number.isFinite(value.x) && Number.isFinite(value.y);

const isBound = ({ element, side, ...others }: Record<string, unknown>): boolean =>
  typeof element === "string" && ID_PATTERN.test(element) && (side === undefined || SIDES.some((one) => one === side)) && Object.keys(others).length === 0;

const END: Rule<LineEnd> = {
  allowed: 'an element and the side to keep to, if any, such as {"element":"k3f9a","side":"left"}, or a point such as {"x":640,"y":320}',
  allows: (value): value is LineEnd => isRecord(value) && (isPoint(value) || isBound(value)),
};

const RANGE: Rule<[number, number]> = {
  allowed: "the lowest and the highest number shown, such as [0,100]",
  allows: (value): value is [number, number] => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && Number(value[0]) < Number(value[1]),
};

const isShort = (value: unknown): boolean => typeof value === "string" && value.length <= 16;

const UNIT: Rule<[string, string]> = {
  allowed: 'what stands before and after a number, such as ["£","M"], each at most 16 letters',
  allows: (value): value is [string, string] => Array.isArray(value) && value.length === 2 && value.every(isShort),
};

export const NAME: Rule<string> = matching(NAME_PATTERN, "1 to 255 characters");
const FILE = matching(ID_PATTERN, "the id of a file of the page");
const ADDRESS = matching(UUID_PATTERN, "the pageId of a page, such as 3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f");
const CUT = written(String.raw`(?:0|[1-9]\d?)(?:\.\d{1,3})?%`, "a share of the picture below 100%, such as 12.5%");

/** What an element has beside its look. */
export interface ElementAttributes {
  /** What a text is, which says which look of the theme it has. */
  tag?: "h1" | "h2" | "h3" | "p" | "ul" | "ol" | "pre" | "table";
  file?: string;
  poster?: string;
  "crop-top"?: string;
  "crop-right"?: string;
  "crop-bottom"?: string;
  "crop-left"?: string;
  sound?: boolean;
  loop?: boolean;
  start?: "click" | "auto";
  shape?: "rect" | "rounded" | "ellipse" | "diamond" | "triangle" | "arrow" | "star" | "callout";
  from?: LineEnd;
  to?: LineEnd;
  route?: "straight" | "elbow" | "curve";
  head?: "none" | "start" | "end" | "both";
  mark?: "bar" | "line" | "area" | "point";
  x?: string;
  y?: string[];
  title?: string;
  stacked?: boolean;
  range?: [number, number];
  colors?: string[];
  labels?: boolean;
  axis?: boolean;
  unit?: [string, string];
  highlight?: string;
  page?: string;
  alt?: string;
  step?: number;
  enter?: "fade" | "rise" | "pop";
  locked?: boolean;
  lang?: string;
  dir?: "ltr" | "rtl" | "auto";
}

/** The rules of some attributes. */
export type Rules<A> = { readonly [N in keyof A]-?: Rule<NonNullable<A[N]>> };

export const ELEMENT_ATTRIBUTES: Rules<ElementAttributes> = {
  tag: oneOf("h1", "h2", "h3", "p", "ul", "ol", "pre", "table"),
  file: FILE,
  poster: FILE,
  "crop-top": CUT,
  "crop-right": CUT,
  "crop-bottom": CUT,
  "crop-left": CUT,
  sound: FLAG,
  loop: FLAG,
  start: oneOf("click", "auto"),
  shape: oneOf("rect", "rounded", "ellipse", "diamond", "triangle", "arrow", "star", "callout"),
  from: END,
  to: END,
  route: oneOf("straight", "elbow", "curve"),
  head: oneOf("none", "start", "end", "both"),
  mark: oneOf("bar", "line", "area", "point"),
  x: NAME,
  y: listOf(NAME, 32),
  title: NAME,
  stacked: FLAG,
  range: RANGE,
  colors: listOf(COLOURS, 32),
  labels: FLAG,
  axis: FLAG,
  unit: UNIT,
  highlight: NAME,
  page: ADDRESS,
  alt: matching(DESCRIPTION_PATTERN, "at most 1024 characters that say what it shows"),
  step: wholeFrom(1, 99),
  enter: oneOf("fade", "rise", "pop"),
  locked: FLAG,
  lang: written("[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8}){0,4}", "a language such as en or pt-BR"),
  dir: oneOf("ltr", "rtl", "auto"),
};
