import { type Rule, shown } from "./rule.js";
import { STYLES, type StyleName } from "./styles.js";

export type PropertyCode = "style_unknown" | "style_value" | "attribute_unknown" | "attribute_value";

/** Why a property cannot be stored: its name, what was written, and what may be. */
export interface PropertyFault {
  code: PropertyCode;
  property: string;
  received: string;
  allowed: string;
}

/** A fault in words for a person or an agent. */
export const faultMessage = ({ code, property, received, allowed }: PropertyFault): string =>
  code === "style_unknown" || code === "attribute_unknown" ? `There is no ${property} here. There are: ${allowed}.` : `${property} is ${received}, and takes ${allowed}.`;

/** The names that have what was written in them, or all when none has. */
const namesNear = (names: readonly string[], property: string): string => {
  const near = names.filter((name) => name.includes(property));
  return (near.length > 0 ? near : names).join(", ");
};

/** A property as it was written. */
export type PropertyWrite = [property: string, value: unknown];

/** A fault that says which names there are, or only those that have what was written in them. */
export const unknownFault = ({ code, names }: { code: PropertyCode; names: readonly string[] }, [property, value]: PropertyWrite): PropertyFault => ({
  code,
  property,
  received: shown(value),
  allowed: namesNear(names, property),
});

const valueFault = ({ code, rule }: { code: PropertyCode; rule: Rule<unknown> }, [property, value]: PropertyWrite): PropertyFault | undefined =>
  rule.allows(value) ? undefined : { code, property, received: shown(value), allowed: rule.allowed };

/** Whether a property is one of a look. */
export const isStyleName = (name: string): name is StyleName => Object.hasOwn(STYLES, name);

/** What is wrong with a property of a look and its value, if anything. */
export const styleFault = (name: string, value: unknown): PropertyFault | undefined =>
  isStyleName(name) ? valueFault({ code: "style_value", rule: STYLES[name] }, [name, value]) : unknownFault({ code: "style_unknown", names: Object.keys(STYLES) }, [name, value]);

/** What is wrong with one of some attributes and its value, if anything. There may be rules of others. */
export const attributeFault = <N extends string>({ names, rules }: { names: readonly N[]; rules: Readonly<Record<N, Rule<unknown>>> }, written: PropertyWrite): PropertyFault | undefined => {
  const name = names.find((one) => one === written[0]);
  return name === undefined ? unknownFault({ code: "attribute_unknown", names }, written) : valueFault({ code: "attribute_value", rule: rules[name] }, written);
};
