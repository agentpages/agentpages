import type { AttributeSelector, Combinator, CssNodePlain, PseudoClassSelectorPlain, SelectorPlain } from "css-tree";
import { Unfit } from "../faults/unfit.js";
import { nodesOf } from "./nodes.js";

/** How many ids, classes and tags a selector has: of two rules the one with more stands. */
export type Weight = readonly [ids: number, classes: number, tags: number];

/** One thing that an element must be for a selector to fit it. */
export type Test =
  | { is: "tag" | "id" | "class"; name: string }
  | { is: "any" }
  | { is: "root" }
  | { is: "attribute"; name: string; wanted: { matcher: string; value: string } | undefined }
  | { is: "place"; step: number; offset: number; isFromEnd: boolean; isOfType: boolean }
  | { is: "not" | "is"; selectors: Selector[] };

/** What joins an element to the one before it in a selector. */
export type Joint = " " | ">" | "+" | "~";

/** One element that a selector goes through. */
export interface Compound {
  tests: [Test, ...Test[]];
  before: { joint: Joint; compound: Compound } | undefined;
}

type Pseudo = "before" | "after";

export interface Selector {
  /** All that it goes through. The element that the rule is for comes last. */
  compounds: Compound[];
  /** The last of them. */
  subject: Compound;
  pseudo: Pseudo | undefined;
  weight: Weight;
}

const SELECTORS =
  "tags, classes, ids, attributes, descendant, >, +, ~, :root, :first-child, :last-child, :only-child, :nth-child(), :nth-last-child(), :first-of-type, :last-of-type, :nth-of-type(), :nth-last-of-type(), :not(), :is(), ::before and ::after";

const unread = (): Unfit => new Unfit(`This selector is not read. There are: ${SELECTORS}`, "selector_unknown");

export const NONE: Weight = [0, 0, 0];
const ID: Weight = [1, 0, 0];
const CLASS: Weight = [0, 1, 0];
const TAG: Weight = [0, 0, 1];

const sum = (one: Weight, other: Weight): Weight => [one[0] + other[0], one[1] + other[1], one[2] + other[2]];

/** Which of two weights wins: above 0 for the first. */
export const compareWeights = (one: Weight, other: Weight): number => one[0] - other[0] || one[1] - other[1] || one[2] - other[2];

const heaviest = (selectors: readonly Selector[]): Weight => {
  const [most = NONE] = selectors.map(({ weight }) => weight).toSorted((one, other) => compareWeights(other, one));
  return most;
};

/** What a part of a selector asks of an element, and how much it weighs. */
interface Part {
  tests: Test[];
  weight: Weight;
  pseudo?: Pseudo;
}

/** Among which elements a place is counted, and from where. */
type Peers = Pick<Extract<Test, { is: "place" }>, "isFromEnd" | "isOfType">;

const CHILD: Peers = { isFromEnd: false, isOfType: false };
const LAST_CHILD: Peers = { isFromEnd: true, isOfType: false };
const OF_TYPE: Peers = { isFromEnd: false, isOfType: true };
const LAST_OF_TYPE: Peers = { isFromEnd: true, isOfType: true };

const first = (peers: Peers): Test => ({ is: "place", step: 0, offset: 1, ...peers });

const NAMED: ReadonlyMap<string, Test[]> = new Map<string, Test[]>([
  ["root", [{ is: "root" }]],
  ["first-child", [first(CHILD)]],
  ["last-child", [first(LAST_CHILD)]],
  ["only-child", [first(CHILD), first(LAST_CHILD)]],
  ["first-of-type", [first(OF_TYPE)]],
  ["last-of-type", [first(LAST_OF_TYPE)]],
]);

const COUNTED: ReadonlyMap<string, Peers> = new Map([
  ["nth-child", CHILD],
  ["nth-last-child", LAST_CHILD],
  ["nth-of-type", OF_TYPE],
  ["nth-last-of-type", LAST_OF_TYPE],
]);

const countedTest = (peers: Peers, count: CssNodePlain | undefined): Test => {
  if (count?.type !== "Nth" || count.selector !== null) throw unread();
  const { nth } = count;
  if (nth.type === "Identifier") return { is: "place", step: 2, offset: nth.name.toLowerCase() === "odd" ? 1 : 0, ...peers };
  return { is: "place", step: Number(nth.a), offset: Number(nth.b), ...peers };
};

const listPart = (name: string, list: CssNodePlain | undefined): Part => {
  if ((name !== "not" && name !== "is") || list?.type !== "SelectorList") throw unread();
  const selectors = nodesOf(list.children, "Selector").map(selectorOf);
  if (selectors.some(({ pseudo }) => pseudo !== undefined)) throw unread();
  return { tests: [{ is: name, selectors }], weight: heaviest(selectors) };
};

const isPseudo = (name: string): name is Pseudo => name === "before" || name === "after";

/** What a rule puts before or after an element, whatever the element is. All rules that set it have it, so it weighs nothing. */
const pseudoPart = (pseudo: string): Part => {
  if (!isPseudo(pseudo)) throw unread();
  return { tests: [{ is: "any" }], weight: NONE, pseudo };
};

const placePart = ({ name, children }: PseudoClassSelectorPlain): Part => {
  const lower = name.toLowerCase();
  if (children === null) {
    const tests = NAMED.get(lower);
    return tests === undefined ? pseudoPart(lower) : { tests, weight: CLASS };
  }
  const peers = COUNTED.get(lower);
  return peers === undefined ? listPart(lower, children[0]) : { tests: [countedTest(peers, children[0])], weight: CLASS };
};

const attributePart = ({ name: { name }, matcher, value, flags }: AttributeSelector): Part => {
  if (flags !== null) throw unread();
  const wanted = value === null ? undefined : { matcher: String(matcher), value: value.type === "String" ? value.value : value.name };
  return { tests: [{ is: "attribute", name, wanted }], weight: CLASS };
};

const partOf = (node: CssNodePlain): Part => {
  if (node.type === "TypeSelector") return node.name === "*" ? { tests: [{ is: "any" }], weight: NONE } : { tests: [{ is: "tag", name: node.name.toLowerCase() }], weight: TAG };
  if (node.type === "IdSelector") return { tests: [{ is: "id", name: node.name }], weight: ID };
  if (node.type === "ClassSelector") return { tests: [{ is: "class", name: node.name }], weight: CLASS };
  if (node.type === "AttributeSelector") return attributePart(node);
  if (node.type === "PseudoClassSelector") return placePart(node);
  if (node.type === "PseudoElementSelector") return pseudoPart(node.name.toLowerCase());
  throw unread();
};

const isJoint = (name: string): name is Joint => [" ", ">", "+", "~"].includes(name);

const jointOf = ({ name }: Combinator): Joint => {
  if (!isJoint(name)) throw unread();
  return name;
};

/** An element of a selector, which must ask for something. */
const compoundOf = ([test, ...more]: readonly Test[], before: Compound["before"]): Compound => {
  if (test === undefined) throw unread();
  return { tests: [test, ...more], before };
};

/** How many elements a selector may go through: more than anybody writes. */
const MOST_COMPOUNDS = 12;

/** A selector as it is matched. Throws `Unfit` when a part of it is not read. */
export function selectorOf({ children }: SelectorPlain): Selector {
  const compounds: Compound[] = [];
  let [tests, weight]: [Test[], Weight] = [[], NONE];
  let before: Compound["before"];
  let pseudo: Pseudo | undefined;
  for (const node of children) {
    if (pseudo !== undefined) throw unread();
    if (node.type === "Combinator") {
      const compound = compoundOf(tests, before);
      compounds.push(compound);
      before = { joint: jointOf(node), compound };
      tests = [];
    } else {
      const part = partOf(node);
      tests = [...tests, ...part.tests];
      weight = sum(weight, part.weight);
      ({ pseudo } = part);
    }
  }
  const subject = compoundOf(tests, before);
  compounds.push(subject);
  if (compounds.length > MOST_COMPOUNDS) throw new Unfit(`This selector goes through ${String(compounds.length)} elements, and ${String(MOST_COMPOUNDS)} are the most. Put a class on the element`, "selector_unknown");
  return { compounds, subject, pseudo, weight };
}

/** The tests of the element that a rule is for. */
export const subjectOf = ({ subject }: Pick<Selector, "subject">): Test[] => subject.tests;

/** Whether a selector is one test and nothing more. */
export const isPlain = ({ compounds, subject, pseudo }: Selector): boolean => compounds.length === 1 && subject.tests.length === 1 && pseudo === undefined;

/** The one class or tag that a selector is, if it is nothing more. */
export const plainOf = (selector: Selector): { is: "class" | "tag"; name: string } | undefined => {
  const [test] = selector.subject.tests;
  return isPlain(selector) && (test.is === "class" || test.is === "tag") ? { is: test.is, name: test.name } : undefined;
};
