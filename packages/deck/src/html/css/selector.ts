import type { AttributeSelector, CssNodePlain, PseudoClassSelectorPlain, SelectorPlain } from "css-tree";
import { textOf } from "./nodes.js";

/** How many ids, classes and tags a selector has: of two rules the one with more stands. */
export type Weight = readonly [ids: number, classes: number, tags: number];

/** One thing that an element must be for a selector to fit it. */
export type Test =
  | { is: "tag" | "id" | "class"; name: string }
  | { is: "any" }
  | { is: "root" }
  | { is: "empty" }
  | { is: "attribute"; name: string; matcher: string | null; value: string }
  | { is: "place"; step: number; offset: number; isFromEnd: boolean; isOfType: boolean }
  | { is: "not" | "one"; selectors: Selector[] };

/** What joins an element to the one before it in a selector. */
export type Joint = " " | ">" | "+" | "~";

export interface Compound {
  tests: Test[];
  joint: Joint;
}

export interface Selector {
  text: string;
  /** The element that the rule is for comes last. */
  compounds: Compound[];
  pseudo: "before" | "after" | undefined;
  weight: Weight;
}

export const SELECTORS = "tags, classes, ids, attributes, descendant, >, +, ~, :first-child, :last-child, :only-child, :nth-child(), :first-of-type, :last-of-type, :nth-of-type(), :not(), :is(), ::before and ::after";

const NONE: Weight = [0, 0, 0];

const sum = (one: Weight, other: Weight): Weight => [one[0] + other[0], one[1] + other[1], one[2] + other[2]];

/** Which of two weights wins: above 0 for the first. */
export const compareWeights = (one: Weight, other: Weight): number => one[0] - other[0] || one[1] - other[1] || one[2] - other[2];

const heaviest = (selectors: readonly Selector[]): Weight => selectors.map(({ weight }) => weight).reduce((most, weight) => (compareWeights(weight, most) > 0 ? weight : most), NONE);

const FIRST = { is: "place", step: 0, offset: 1 } as const;

const PLACES: Readonly<Record<string, Test[]>> = {
  "first-child": [{ ...FIRST, isFromEnd: false, isOfType: false }],
  "last-child": [{ ...FIRST, isFromEnd: true, isOfType: false }],
  "only-child": [{ ...FIRST, isFromEnd: false, isOfType: false }, { ...FIRST, isFromEnd: true, isOfType: false }],
  "first-of-type": [{ ...FIRST, isFromEnd: false, isOfType: true }],
  "last-of-type": [{ ...FIRST, isFromEnd: true, isOfType: true }],
  "only-of-type": [{ ...FIRST, isFromEnd: false, isOfType: true }, { ...FIRST, isFromEnd: true, isOfType: true }],
  root: [{ is: "root" }],
  empty: [{ is: "empty" }],
};

const countOf = (child: CssNodePlain | undefined): [step: number, offset: number] | undefined => {
  if (child?.type !== "Nth" || child.selector !== null) return undefined;
  if (child.nth.type === "Identifier") return [2, child.nth.name.toLowerCase() === "odd" ? 1 : 0];
  return [Number(child.nth.a ?? 0), Number(child.nth.b ?? 0)];
};

const nthTest = (name: string, children: readonly CssNodePlain[]): Test[] | undefined => {
  const count = /^nth-(?:last-)?(?:child|of-type)$/u.test(name) ? countOf(children[0]) : undefined;
  return count && [{ is: "place", step: count[0], offset: count[1], isFromEnd: name.includes("last"), isOfType: name.endsWith("type") }];
};

const listTest = (name: string, children: readonly CssNodePlain[]): Test[] | undefined => {
  const [list] = children;
  if (!["not", "is", "where"].includes(name) || list?.type !== "SelectorList") return undefined;
  const selectors = list.children.map((child) => (child.type === "Selector" ? selectorOf(child) : undefined));
  const known = selectors.filter((selector) => selector !== undefined).filter(({ pseudo }) => pseudo === undefined);
  return known.length === selectors.length ? [{ is: name === "not" ? "not" : "one", selectors: known }] : undefined;
};

const pseudoTests = ({ name, children }: PseudoClassSelectorPlain): Test[] | undefined => {
  const lower = name.toLowerCase();
  if (children === null) return Object.hasOwn(PLACES, lower) ? PLACES[lower] : undefined;
  return nthTest(lower, children) ?? listTest(lower, children);
};

const wordIn = ({ value }: AttributeSelector): string => (value?.type === "String" ? value.value : (value?.name ?? ""));

const testsOf = (node: CssNodePlain): Test[] | undefined => {
  switch (node.type) {
    case "TypeSelector":
      return [node.name === "*" ? { is: "any" } : { is: "tag", name: node.name.toLowerCase() }];
    case "IdSelector":
      return [{ is: "id", name: node.name }];
    case "ClassSelector":
      return [{ is: "class", name: node.name }];
    case "AttributeSelector":
      return [{ is: "attribute", name: node.name.name, matcher: node.matcher, value: wordIn(node) }];
    case "PseudoClassSelector":
      return pseudoTests(node);
    default:
      return undefined;
  }
};

const isJoint = (name: string): name is Joint => [" ", ">", "+", "~"].includes(name);

const pseudoOf = (node: CssNodePlain | undefined): "before" | "after" | undefined => {
  const name = node?.type === "PseudoElementSelector" || node?.type === "PseudoClassSelector" ? node.name.toLowerCase() : undefined;
  return name === "before" || name === "after" ? name : undefined;
};

const MOST_COMPOUNDS = 12;

/** The elements that a selector goes through, or nothing when it has a part that is not read or is longer than anybody writes one. */
const compoundsOf = (nodes: readonly CssNodePlain[]): Compound[] | undefined => {
  const compounds: Compound[] = [{ tests: [], joint: " " }];
  for (const node of nodes) {
    const tests = node.type === "Combinator" ? [] : testsOf(node);
    if (tests === undefined) return undefined;
    if (node.type !== "Combinator") compounds.at(-1)?.tests.push(...tests);
    else if (isJoint(node.name)) compounds.push({ tests: [], joint: node.name });
    else return undefined;
  }
  return compounds.length > MOST_COMPOUNDS ? undefined : compounds;
};

const weightOfTest = (test: Test, name: string): Weight => {
  if (test.is === "id") return [1, 0, 0];
  if (test.is === "tag") return [0, 0, 1];
  if (test.is === "any") return NONE;
  if (test.is === "not" || test.is === "one") return name === "where" ? NONE : heaviest(test.selectors);
  return [0, 1, 0];
};

const weightOf = (node: CssNodePlain): Weight => {
  if (node.type === "Combinator") return NONE;
  const [test] = testsOf(node) ?? [];
  return test === undefined ? NONE : weightOfTest(test, node.type === "PseudoClassSelector" ? node.name.toLowerCase() : "");
};

/** A selector as it is matched, or nothing when a part of it is not read. */
export function selectorOf(written: SelectorPlain): Selector | undefined {
  const pseudo = pseudoOf(written.children.at(-1));
  const nodes = pseudo === undefined ? written.children : written.children.slice(0, -1);
  const compounds = compoundsOf(nodes);
  if (compounds === undefined) return undefined;
  const weight = nodes.map(weightOf).reduce(sum, pseudo === undefined ? NONE : [0, 0, 1]);
  return { text: textOf(written), compounds, pseudo, weight };
}

/** The tests of the element that a rule is for. */
export const subjectOf = ({ compounds }: Pick<Selector, "compounds">): Test[] => compounds.at(-1)?.tests ?? [];

/** The one class or tag that a selector is, if it is nothing more. */
export const plainOf = ({ compounds, pseudo }: Selector): { is: "class" | "tag"; name: string } | undefined => {
  const [test, ...more] = subjectOf({ compounds });
  if (compounds.length !== 1 || more.length > 0 || pseudo !== undefined || test === undefined) return undefined;
  return test.is === "class" || test.is === "tag" ? { is: test.is, name: test.name } : undefined;
};
