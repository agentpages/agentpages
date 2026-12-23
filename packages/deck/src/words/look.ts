import { styleFault } from "../properties/style-fault.js";
import type { Style } from "../properties/styles.js";

const pairsIn = (css: string): [string, string][] =>
  css.split(";").map((one) => {
    const at = one.indexOf(":");
    return [one.slice(0, at), one.slice(at + 1)];
  });

/** A look as a text holds it: CSS without spaces around, each property once, in the order of their names. */
export const lookText = (style: Style): string | null => {
  const css = new Map(Object.entries<string>(style).map(([name, value]) => [name, `${name}:${value}`]));
  return [...css.keys()].toSorted().map((name) => css.get(name)).join(";") || null;
};

/** The look that a text holds. */
export const lookIn = (css: unknown): Style => (typeof css === "string" ? Object.fromEntries(pairsIn(css)) : {});

/** Whether a text can hold some CSS as a look. */
export const isLook = (css: unknown): boolean => {
  const look = lookIn(css);
  return lookText(look) === css && Object.entries(look).every(([name, value]) => styleFault(name, value) === undefined);
};
