import type { Style, StyleName } from "../../properties/styles.js";
import type { Theme, ThemedKind } from "../../theme/theme.js";
import { STYLE_NAMES } from "../look/base.js";
import { CORNERS, SIDES } from "../values/shorthands.js";

const short = (value: string): string => (value === "0px" ? "0" : value);

/** One to four values for four sides, as few as say the same. */
const fourText = ([top = "", right = "", bottom = "", left = ""]: readonly string[]): string => {
  if (left !== right) return `${top} ${right} ${bottom} ${left}`;
  if (bottom !== top) return `${top} ${right} ${bottom}`;
  return right === top ? top : `${top} ${right}`;
};

const flexText = ([grow = "", shrink = "", basis = ""]: readonly string[]): string => (shrink === "1" && basis === "0%" ? grow : `${grow} ${shrink} ${basis === "0" ? "0px" : basis}`);

interface Shorthand {
  name: string;
  names: readonly StyleName[];
  text: (values: readonly string[]) => string | undefined;
}

/** The properties that are written as one when an element has all of them. */
const SHORTHANDS: readonly Shorthand[] = [
  { name: "inset", names: SIDES, text: fourText },
  { name: "margin", names: SIDES.map((side) => `margin-${side}` as const), text: fourText },
  { name: "padding", names: SIDES.map((side) => `padding-${side}` as const), text: fourText },
  { name: "gap", names: ["row-gap", "column-gap"], text: ([row = "", column = ""]) => (row === column ? row : `${row} ${column}`) },
  { name: "flex", names: ["flex-grow", "flex-shrink", "flex-basis"], text: flexText },
  { name: "border", names: SIDES.map((side) => `border-${side}` as const), text: ([first, ...rest]) => (rest.every((value) => value === first) ? first : undefined) },
  { name: "border-radius", names: CORNERS.map((corner) => `border-${corner}-radius` as const), text: fourText },
];

type Written = [name: string, value: string];

const joined = (style: Style, { name, names, text }: Shorthand): { first: StyleName; written: Written } | undefined => {
  const values = names.flatMap((one) => (style[one] === undefined ? [] : [short(style[one])]));
  const value = values.length === names.length ? text(values) : undefined;
  const [first] = names;
  return value === undefined || first === undefined ? undefined : { first, written: [name, value] };
};

/** The properties of a look, in the order of the list of all, those that go together as one. */
const writtenOf = (style: Style): Written[] => {
  const found = SHORTHANDS.flatMap((shorthand) => {
    const one = joined(style, shorthand);
    return one === undefined ? [] : [{ ...one, names: shorthand.names }];
  });
  return STYLE_NAMES.flatMap((name): Written[] => {
    const shorthand = found.find(({ names }) => names.includes(name));
    if (shorthand !== undefined) return shorthand.first === name ? [shorthand.written] : [];
    const value = style[name];
    return value === undefined ? [] : [[name, short(value)]];
  });
};

/** A look as CSS. */
export const cssOf = ({ isolation, ...style }: Style & { isolation?: string }): string =>
  [...writtenOf(style), ...(isolation === undefined ? [] : [["isolation", isolation]])]
    .map(([name, value]) => `${name}:${value}`)
    .join("; ");

/** The tag that the look of a kind is written for. */
export const TAG_OF_KIND: Readonly<Record<ThemedKind, string>> = {
  slide: "section",
  h1: "h1",
  h2: "h2",
  h3: "h3",
  p: "p",
  ul: "ul",
  ol: "ol",
  pre: "pre",
  table: "table",
  th: "th",
  td: "td",
  picture: "img",
  video: "video",
  shape: "shape",
  line: "line",
  chart: "chart",
  drawing: "svg",
  frame: "frame",
};

const isKind = (name: string): name is ThemedKind => Object.hasOwn(TAG_OF_KIND, name);

const rootRule = ({ colors, fonts }: Theme, root: string): string[] => {
  const tokens = [...Object.entries(colors), ...Object.entries(fonts)].map(([name, value]) => `--${name}:${value}`);
  return tokens.length === 0 ? [] : [`${root}{${tokens.join("; ")}}`];
};

const sharedRules = ({ kinds, styles }: Pick<Theme, "kinds" | "styles">): string[] => [
  ...Object.keys(kinds)
    .filter(isKind)
    .map((kind) => `${TAG_OF_KIND[kind]}{${cssOf(kinds[kind] ?? {})}}`),
  ...styles.map(({ name, style }) => `.${name}{${cssOf(style)}}`),
];

/** The looks of the kinds and the styles of a theme, as the rules of a stylesheet. */
export const sharedCss = (theme: Pick<Theme, "kinds" | "styles">): string => sharedRules(theme).join("\n");

/** The look that a deck shares, as the rules of a stylesheet. Its colours and fonts are set on `root`, such as `:root`. */
export const themeCss = (theme: Theme, root: string): string => [...rootRule(theme, root), ...sharedRules(theme)].join("\n");
