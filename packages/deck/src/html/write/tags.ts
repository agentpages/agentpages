import type { Style } from "../../properties/styles.js";
import { cssOf } from "./css.js";
import { quoted } from "./escape.js";

/** The attributes of a tag. One without a value is not written. */
export type Attributes = Record<string, string | undefined>;

/** CSS in an attribute: names of fonts stand in single quotes, so that the double ones of the attribute need no escape. */
export const styleText = (style: Style & { isolation?: string }): string | undefined => {
  const css = cssOf(style);
  return css === "" ? undefined : css.includes("'") ? css : css.replaceAll('"', "'");
};

export const opening = (tag: string, attributes: Attributes = {}): string => {
  const written = Object.entries(attributes).flatMap(([name, value]) => (value === undefined ? [] : [value === "" && name !== "alt" ? ` ${name}` : ` ${name}="${quoted(value)}"`]));
  return `<${tag}${written.join("")}>`;
};

/** An element, with what is in it. */
export const element = (tag: string, { attributes = {}, inner }: { attributes?: Attributes; inner: string }): string => `${opening(tag, attributes)}${inner}</${tag}>`;
