import { matching, type Rule } from "../properties/rule.js";
import type { Style } from "../properties/styles.js";
import { FAMILIES, HEX } from "../properties/values.js";

/** What the theme gives a look to by kind, wherever it is in the deck. */
export const THEMED_KINDS = ["slide", "h1", "h2", "h3", "p", "ul", "ol", "pre", "table", "th", "td", "picture", "video", "shape", "line", "chart", "drawing", "frame"] as const;

export type ThemedKind = (typeof THEMED_KINDS)[number];

/** A look that elements share by naming it. */
export interface ThemeStyle {
  id: string;
  /** What an agent writes as a class. No other style of the theme reads as the same. */
  name: string;
  style: Style;
}

/** The look that a deck shares. */
export interface Theme {
  /** Each is `var(--name)`. No font has the name of a colour. */
  colors: Record<string, string>;
  fonts: Record<string, string>;
  kinds: { [K in ThemedKind]?: Style };
  /** In the order they apply: of two that an element names, the later one wins. */
  styles: ThemeStyle[];
}

/** What a name of the theme stands for. */
export type ThemeToken = { color: string } | { font: string };

const isToken = (value: object): boolean =>
  Object.keys(value).length === 1 && (("color" in value && HEX.allows(value.color)) || ("font" in value && FAMILIES.allows(value.font)));

export const TOKEN: Rule<ThemeToken> = {
  allowed: `{"color": …} with ${HEX.allowed}, or {"font": …} with ${FAMILIES.allowed}`,
  allows: (value): value is ThemeToken => typeof value === "object" && value !== null && isToken(value),
};

/** The name of a colour or a font, written `var(--name)`. */
export const TOKEN_NAME: Rule<string> = matching(/^[\w-]{1,64}$/u, "1 to 64 letters, digits, _ and -");

/** The name of a style, written as a class. */
export const STYLE_CLASS: Rule<string> = matching(/^[A-Za-z_][\w-]{0,63}$/u, "a letter or _, and then up to 63 letters, digits, _ and -");
