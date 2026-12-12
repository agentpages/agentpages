import type { Style } from "../../properties/styles.js";
import { numberText } from "../values/amount.js";
import { INHERITED, type InheritedName, INITIAL } from "./base.js";
import type { Environment, Look } from "./look.js";
import type { Variables } from "./variables.js";

export const pxOf = (value: string): number => Number.parseFloat(value);

/** What a value is for the elements in the one that has it: em are of its own font's size. */
const passedOn = (name: InheritedName, { value, size }: { value: string; size: number }): string => (name === "letter-spacing" && value.endsWith("em") ? `${numberText(pxOf(value) * size)}px` : value);

/** What the elements in an element are read against. */
export const environmentOf = ({ entries, around }: Look, variables: Variables): Environment => {
  const size = pxOf(entries.get("font-size")?.value ?? around.inherited["font-size"]);
  const held = (name: InheritedName): string => {
    const value = entries.get(name)?.value;
    return value === undefined ? around.inherited[name] : passedOn(name, { value, size });
  };
  return {
    inherited: inheritedFrom(held),
    own: Object.fromEntries([...entries].map(([name, { value }]) => [name, value])),
    variables,
  };
};

/** The inherited properties, each as a function gives it. */
export const inheritedFrom = (valueFor: (name: InheritedName) => string): Record<InheritedName, string> => {
  const inherited = Object.fromEntries(INHERITED.map((name) => [name, valueFor(name)]));
  return { ...INITIAL, ...inherited };
};

/** What HTML says of a tag, with its sizes in px of the words around it. */
export const baseIn = (tagLook: Style, around: Environment): Style => {
  const size = tagLook["font-size"];
  return size === undefined ? tagLook : { ...tagLook, "font-size": `${numberText(pxOf(size) * pxOf(around.inherited["font-size"]))}px` };
};
