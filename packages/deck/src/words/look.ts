import { isStyleName, styleFault } from "../properties/style-fault.js";
import type { Style } from "../properties/styles.js";

const pairsIn = (css: string): [string, string][] =>
  css.split(";").map((one) => {
    const at = one.indexOf(":");
    return [one.slice(0, at), one.slice(at + 1)];
  });

/** A look as a text holds it: CSS without spaces around, each property once, in the order of their names. */
export const lookText = (style: Style): string | null =>
  Object.entries<string>(style).toSorted(([one], [other]) => (one < other ? -1 : 1)).map(([name, value]) => `${name}:${value}`).join(";") || null;

/** The look that a text holds. */
export const lookIn = (css: unknown): Style => (typeof css === "string" ? Object.fromEntries(pairsIn(css).filter(([name]) => isStyleName(name))) : {});

/** Whether a text can hold some CSS as a look. */
export const isLook = (css: unknown): boolean => {
  if (css === null) return true;
  const look = lookIn(css);
  return lookText(look) === css && Object.entries(look).every(([name, value]) => styleFault(name, value) === undefined);
};
