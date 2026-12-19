import type { Budget } from "../faults/budget.js";
import { attributeOf, type TagNode, tagsIn } from "../source/nodes.js";
import type { Compound, Selector, Test } from "./selector.js";

const peersOf = (node: TagNode): TagNode[] => (node.parent === undefined ? [node] : tagsIn(node.parent));

const isNth = ({ step, offset }: { step: number; offset: number }, place: number): boolean =>
  step === 0 ? place === offset : (place - offset) / step >= 0 && (place - offset) % step === 0;

const isPlaced = (test: Extract<Test, { is: "place" }>, node: TagNode): boolean => {
  if (!test.isFromEnd && !test.isOfType) return isNth(test, node.position);
  const peers = peersOf(node).filter(({ tag }) => !test.isOfType || tag === node.tag);
  const at = peers.indexOf(node);
  return isNth(test, test.isFromEnd ? peers.length - at : at + 1);
};

const MATCHERS: Readonly<Record<string, (held: string, value: string) => boolean>> = {
  "=": (held, value) => held === value,
  "~=": (held, value) => held.split(/\s+/u).includes(value),
  "^=": (held, value) => held.startsWith(value),
  "$=": (held, value) => held.endsWith(value),
  "*=": (held, value) => held.includes(value),
  "|=": (held, value) => held === value || held.startsWith(`${value}-`),
};

const hasAttribute = ({ name, matcher, value }: Extract<Test, { is: "attribute" }>, node: TagNode): boolean => {
  const held = attributeOf(node, name);
  return held !== undefined && (matcher === null || MATCHERS[matcher]?.(held, value) === true);
};

const isNamed = ({ is, name }: Extract<Test, { is: "tag" | "id" | "class" }>, node: TagNode): boolean => {
  if (is === "tag") return node.tag.toLowerCase() === name;
  return is === "id" ? attributeOf(node, "id") === name : node.classes.includes(name);
};

/** Finds out which selectors fit an element, within a budget. */
export class Matcher {
  readonly #budget: Budget;

  constructor(budget: Budget) {
    this.#budget = budget;
  }

  matches(selector: Selector, node: TagNode): boolean {
    return this.#fitsFrom({ compounds: selector.compounds, at: selector.compounds.length - 1 }, node);
  }

  #passes(test: Test, node: TagNode): boolean {
    if (test.is === "any") return true;
    if (test.is === "class") this.#budget.spend("classes", node.classes.length);
    if ("name" in test && test.is !== "attribute") return isNamed(test, node);
    return test.is === "attribute" ? hasAttribute(test, node) : this.#passesPlace(test, node);
  }

  #passesPlace(test: Extract<Test, { is: "root" | "empty" | "place" | "not" | "one" }>, node: TagNode): boolean {
    if (test.is === "root") return node.tag === "html";
    if (test.is === "empty") return node.children.length === 0;
    if (test.is === "place") {
      this.#budget.spend("selectors", test.isFromEnd || test.isOfType ? (node.parent?.children.length ?? 0) : 0);
      return isPlaced(test, node);
    }
    return test.selectors.some((selector) => this.matches(selector, node)) === (test.is === "one");
  }

  #fitsFrom({ compounds, at }: { compounds: readonly Compound[]; at: number }, node: TagNode): boolean {
    this.#budget.spend("selectors", 1);
    const compound = compounds[at];
    if (compound === undefined) return true;
    if (!compound.tests.every((test) => this.#passes(test, node))) return false;
    return at === 0 || this.#before(compound, node).some((other) => this.#fitsFrom({ compounds, at: at - 1 }, other));
  }

  /** The elements that may stand before this one in a selector. */
  #before({ joint }: Compound, node: TagNode): TagNode[] {
    if (joint === ">") return node.parent === undefined ? [] : [node.parent];
    if (joint === " ") return ancestorsOf(node);
    const peers = peersOf(node);
    this.#budget.spend("selectors", peers.length);
    const before = peers.slice(0, node.position - 1);
    return joint === "+" ? before.slice(-1) : before;
  }
}

const ancestorsOf = (node: TagNode): TagNode[] => (node.parent === undefined ? [] : [node.parent, ...ancestorsOf(node.parent)]);
