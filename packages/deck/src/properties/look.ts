import { ID_PATTERN } from "@agentpages/protocol";
import { attributeFault, isStyleName, type PropertyFault, type PropertyWrite, styleFault, unknownFault } from "./check.js";
import { fitting } from "./fitting.js";
import type { Rule } from "./rule.js";
import { type Style, STYLES } from "./styles.js";

const STYLE_NAMES = Object.keys(STYLES).filter(isStyleName);

/** The look among what is held. */
export const styleIn = (held: ReadonlyMap<string, unknown>): Style => fitting<Style>({ names: STYLE_NAMES, rules: STYLES, held });

const CLASS = "class/";

const isClass = (property: string): boolean => property.startsWith(CLASS) && ID_PATTERN.test(property.slice(CLASS.length));

/** The ids of the styles that are named among what is held. */
export const classesIn = (held: ReadonlyMap<string, unknown>): string[] => [...held.keys()].filter(isClass).map((property) => property.slice(CLASS.length)).toSorted();

/** What is only ever true: without it there is no entry. */
export const ONLY_TRUE: Rule<true> = { allowed: "true", allows: (value): value is true => value === true };

/** Some attributes and what each may be. There may be rules of others. */
interface Attributes<N extends string> {
  names: readonly N[];
  rules: Readonly<Record<N, Rule<unknown>>>;
}

/** What is wrong with a property of what has a look and some attributes, if anything. */
export const styledFault = <N extends string>({ names, rules }: Attributes<N>, write: PropertyWrite): PropertyFault | undefined => {
  if (isStyleName(write[0])) return styleFault(...write);
  const fault = attributeFault({ names, rules }, write);
  return fault?.code === "attribute_unknown" ? unknownFault({ code: fault.code, names: [...names, ...STYLE_NAMES] }, write) : fault;
};

/** The same for what can name styles too. */
export const lookFault = <N extends string>(attributes: Attributes<N>, write: PropertyWrite): PropertyFault | undefined =>
  isClass(write[0]) ? attributeFault({ names: [write[0]], rules: { [write[0]]: ONLY_TRUE } }, write) : styledFault(attributes, write);
