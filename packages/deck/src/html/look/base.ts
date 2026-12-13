import { isStyleName } from "../../properties/style-fault.js";
import { type Style, type StyleName, STYLES } from "../../properties/styles.js";

/** Every property of a look, in the order in which they are written. */
export const STYLE_NAMES: readonly StyleName[] = Object.keys(STYLES).filter(isStyleName);

/** A property that an element takes from the one it is in when nothing says otherwise. */
export type InheritedName =
  | "color"
  | "font-family"
  | "font-size"
  | "font-weight"
  | "font-style"
  | "font-variant-numeric"
  | "line-height"
  | "letter-spacing"
  | "text-align"
  | "text-transform"
  | "text-shadow"
  | "white-space"
  | "text-wrap"
  | "writing-mode";

export const INHERITED: readonly InheritedName[] = [
  "color",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-variant-numeric",
  "line-height",
  "letter-spacing",
  "text-align",
  "text-transform",
  "text-shadow",
  "white-space",
  "text-wrap",
  "writing-mode",
];

export const isInherited = (name: string): name is InheritedName => INHERITED.some((one) => one === name);

const AUTO = "auto";
const NOTHING = "0px";

/** What a property is when nothing says otherwise. */
export const INITIAL: Readonly<Record<StyleName, string>> = {
  position: "relative",
  left: AUTO,
  top: AUTO,
  right: AUTO,
  bottom: AUTO,
  "z-index": AUTO,
  width: AUTO,
  height: AUTO,
  "max-width": "none",
  "min-height": NOTHING,
  "margin-top": NOTHING,
  "margin-right": NOTHING,
  "margin-bottom": NOTHING,
  "margin-left": NOTHING,
  "padding-top": NOTHING,
  "padding-right": NOTHING,
  "padding-bottom": NOTHING,
  "padding-left": NOTHING,
  display: "block",
  "flex-direction": "row",
  "row-gap": NOTHING,
  "column-gap": NOTHING,
  "justify-content": "normal",
  "align-items": "normal",
  "align-self": AUTO,
  "flex-grow": "0",
  "flex-shrink": "1",
  "flex-basis": AUTO,
  "grid-template-columns": "none",
  "grid-column": AUTO,
  "vertical-align": "baseline",
  background: "transparent",
  "border-top": "none",
  "border-right": "none",
  "border-bottom": "none",
  "border-left": "none",
  "border-top-left-radius": NOTHING,
  "border-top-right-radius": NOTHING,
  "border-bottom-right-radius": NOTHING,
  "border-bottom-left-radius": NOTHING,
  "box-shadow": "none",
  opacity: "1",
  filter: "none",
  transform: "none",
  "object-fit": "fill",
  "object-position": "50% 50%",
  "mix-blend-mode": "normal",
  color: "#000000",
  "font-family": "serif",
  "font-size": "16px",
  "font-weight": "400",
  "font-style": "normal",
  "font-variant-numeric": "normal",
  "line-height": "normal",
  "letter-spacing": NOTHING,
  "text-align": "start",
  "text-transform": "none",
  "text-shadow": "none",
  "text-decoration": "none",
  "text-decoration-color": "#000000",
  "text-decoration-thickness": AUTO,
  "white-space": "normal",
  "text-wrap": "wrap",
  "writing-mode": "horizontal-tb",
};

const BOLD = { "font-weight": "700" };
const BOLDER = { "font-weight": "bolder" };
const ITALIC = { "font-style": "italic" };
const MONO = { "font-family": "monospace" };
const STRUCK = { "text-decoration": "line-through" };
const UNDERLINED = { "text-decoration": "underline" };

/**
 * The look that HTML gives a tag, as a browser does, with no margins and paddings. A link takes the colour of its words.
 * Sizes are in em of the words around, and `bolder` is beside their weight.
 */
const LOOKS: Readonly<Record<string, Style>> = {
  h1: { "font-size": "2em", ...BOLD },
  h2: { "font-size": "1.5em", ...BOLD },
  h3: { "font-size": "1.17em", ...BOLD },
  h4: { "font-size": "1em", ...BOLD },
  h5: { "font-size": "0.83em", ...BOLD },
  h6: { "font-size": "0.67em", ...BOLD },
  hr: { "border-top": "1px solid #9a9a9a", "border-right": "1px solid #eeeeee", "border-bottom": "1px solid #eeeeee", "border-left": "1px solid #9a9a9a" },
  b: BOLDER,
  strong: BOLDER,
  i: ITALIC,
  em: ITALIC,
  cite: ITALIC,
  dfn: ITALIC,
  var: ITALIC,
  address: ITALIC,
  small: { "font-size": "0.8333em" },
  sup: { "font-size": "0.8333em" },
  sub: { "font-size": "0.8333em" },
  u: UNDERLINED,
  ins: UNDERLINED,
  a: UNDERLINED,
  s: STRUCK,
  del: STRUCK,
  code: MONO,
  kbd: MONO,
  samp: MONO,
  pre: { ...MONO, "white-space": "pre" },
  mark: { background: "#ffff00", color: "#000000" },
  shape: { display: "flex", "flex-direction": "column", "align-items": "center", "justify-content": "center", "text-align": "center" },
  th: { ...BOLD, "text-align": "center", "vertical-align": "middle" },
  td: { "vertical-align": "middle" },
};

/** Some looks over each other: of two that say the same property, the later one stands. */
export const layered = (looks: readonly (Style | undefined)[]): Style => {
  const all: Style = {};
  for (const look of looks) Object.assign(all, look);
  return all;
};

const byCode = ([one]: readonly [string, unknown], [other]: readonly [string, unknown]): number => (one < other ? -1 : 1);

/** The same text for two things that say the same in another order. */
export const keyOf = (all: object): string => JSON.stringify(Object.entries(all).toSorted(byCode));

/** What HTML says of the look of a tag. */
export const lookOfTag = (tag: string): Style => (Object.hasOwn(LOOKS, tag) ? (LOOKS[tag] ?? {}) : {});
