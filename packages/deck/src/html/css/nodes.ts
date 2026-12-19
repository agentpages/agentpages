import { type CssNodePlain, type FunctionNodePlain, fromPlainObject, generate, parse, type ParseOptions, toPlainObject } from "css-tree";
import { Unfit } from "../faults/unfit.js";

/** A part of a value of CSS, such as a length, a word or a function. */
export type CssPart = CssNodePlain;

/** Some CSS as a tree whose lists are arrays. */
export const treeOfCss = (text: string, options: ParseOptions): CssNodePlain => toPlainObject(parse(text, options));

/** Those nodes that are of one type. */
export const nodesOf = <T extends CssNodePlain["type"]>(nodes: readonly CssNodePlain[], type: T): Extract<CssNodePlain, { type: T }>[] => nodes.filter((node): node is Extract<CssNodePlain, { type: T }> => node.type === type);

/** What is in a node, which is nothing in a word or a number. */
export const childrenOf = (node: CssNodePlain): readonly CssNodePlain[] => ("children" in node && node.children !== null ? node.children : []);

/** A part as it would be written. The generator changes what it is given, so it gets a copy. */
export const textOf = (part: CssPart): string => generate(fromPlainObject(structuredClone(part)));

export const textOfAll = (parts: readonly CssPart[]): string => parts.map(textOf).join(" ").replaceAll(/ ?, ?/gu, ", ");

/** The part that stands alone, if one does. */
export const only = (parts: readonly CssPart[]): CssPart | undefined => (parts.length === 1 ? parts[0] : undefined);

const MOST_NESTED = 24;

/** Whether brackets are in each other no deeper than anybody writes them, so that nothing that follows them in runs out of room. */
export const isShallow = (text: string): boolean => {
  let depth = 0;
  for (const letter of text) {
    if ("([{".includes(letter)) depth += 1;
    if (")]}".includes(letter)) depth = Math.max(0, depth - 1);
    if (depth > MOST_NESTED) return false;
  }
  return true;
};

const parsed = (text: string): CssPart => {
  try {
    return treeOfCss(text, { context: "value" });
  } catch (error) {
    if (error instanceof SyntaxError) throw new Unfit(`"${text}" is no value of CSS`, "css_form");
    throw error;
  }
};

/** The parts of a value. Throws `Unfit` when it is none. */
export const partsOf = (text: string): CssPart[] => {
  if (!isShallow(text)) throw new Unfit("This value has too many brackets in each other", "limit");
  const value = parsed(text);
  return value.type === "Value" ? value.children : [value];
};

/** The function that a part is, if its name is one that is looked for. */
export const functionIn = (part: CssPart | undefined, name: RegExp): FunctionNodePlain | undefined => (part?.type === "Function" && name.test(part.name) ? part : undefined);

export const isFunction = (part: CssPart | undefined, name: RegExp): boolean => functionIn(part, name) !== undefined;

/** Whether a part is a sign. Those of a sum have their space with them. */
export const isOperator = (part: CssPart, sign: string): boolean => part.type === "Operator" && part.value.trim() === sign;

/** The word that a part is, in lowercase, if it is one. */
export const wordOf = (part: CssPart | undefined): string | undefined => (part?.type === "Identifier" ? part.name.toLowerCase() : undefined);

/** The parts between each `,` or `/`. */
export const splitAt = (parts: readonly CssPart[], sign: "," | "/"): CssPart[][] => {
  const groups: CssPart[][] = [[]];
  for (const part of parts) {
    if (isOperator(part, sign)) groups.push([]);
    else groups.at(-1)?.push(part);
  }
  return groups;
};
