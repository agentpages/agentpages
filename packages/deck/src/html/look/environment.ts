import { isStyleName } from "../../properties/style-fault.js";
import type { Style } from "../../properties/styles.js";
import { numberText, type Surroundings } from "../values/amount.js";
import { weightBeside } from "../values/weight.js";
import { INHERITED, type InheritedName, INITIAL } from "./base.js";
import type { Environment, HtmlLook } from "./look.js";
import type { Variables } from "./variables.js";

/** The number of a size, whether it is in px or in em. */
export const pxOf = (value: string): number => Number(value.replace(/(?:px|em)$/u, ""));

/** What a value is for the elements in the one that has it: em are of its own font's size. */
const passedOn = (name: InheritedName, { value, size }: { value: string; size: number }): string => (name === "letter-spacing" && value.endsWith("em") ? `${numberText(pxOf(value) * size)}px` : value);

/** What the elements in an element are read against. */
export const environmentOf = ({ entries, around }: HtmlLook, variables: Variables): Environment => {
  const size = pxOf(entries.get("font-size")?.value ?? around.inherited["font-size"]);
  const held = (name: InheritedName): string => {
    const value = entries.get(name)?.value;
    return value === undefined ? around.inherited[name] : passedOn(name, { value, size });
  };
  return {
    inherited: inheritedFrom(held),
    own: Object.fromEntries([...entries].map(([name, { value }]) => [name, value])),
    variables,
    mark: around.mark,
  };
};

/** The inherited properties, each as a function gives it. */
const inheritedFrom = (valueFor: (name: InheritedName) => string): Record<InheritedName, string> => {
  const inherited = Object.fromEntries(INHERITED.map((name) => [name, valueFor(name)]));
  return { ...INITIAL, ...inherited };
};

/** What the page around the slides is read against. */
export const outermostWith = (variables: Variables): Environment => ({ mark: "disc", inherited: inheritedFrom((name) => INITIAL[name]), own: {}, variables });

/** What HTML says of a tag, with its sizes in px and its weight as a number, beside the words around it. */
export const baseIn = (tagLook: Style, { inherited }: Environment): Style => {
  const size = tagLook["font-size"];
  const weight = weightBeside(tagLook["font-weight"], inherited["font-weight"]);
  return {
    ...tagLook,
    ...(size !== undefined && { "font-size": `${numberText(pxOf(size) * pxOf(inherited["font-size"]))}px` }),
    ...(weight !== undefined && { "font-weight": weight }),
  };
};

/** Gives a look what HTML says of its tag, wherever nothing else is said. */
export const withBase = (look: HtmlLook): void => {
  for (const [name, value] of Object.entries(baseIn(look.tagLook, look.around))) {
    if (isStyleName(name) && !look.entries.has(name)) look.entries.set(name, { value, isOwn: false });
  }
};

/** What lengths and colours in an element are read against. */
export const surroundingsIn = ({ inherited }: Environment, { around, canvas }: { around: Environment; canvas: Surroundings["canvas"] }): Surroundings => ({
  size: pxOf(inherited["font-size"]),
  weight: around.inherited["font-weight"],
  colour: inherited.color,
  canvas,
});
