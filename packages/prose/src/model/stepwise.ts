import { Fragment, type Node, Slice } from "prosemirror-model";
import { ReplaceStep, type Step, StepMap, type Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import type { Moves } from "./held.js";
import { isWhole, wholeWrites } from "./moves.js";
import { stepWrites } from "./steps.js";
import type { TextWrite } from "./writing.js";

/** Some edits, each on the document that the one before it left, and how to write them. */
export interface Editing {
  edits: readonly Transform[];
  moves: Moves;
  /** The most bytes that one change is to take. */
  most: number;
}

const NAMES = new Set(["id", "column"]);

/** A block as the steps after the one that put it in left it, but by the names it came with. What is in it is found by them too. */
const asItCame = (left: Node, came: Node): Node => {
  const names = Object.fromEntries(Object.entries(came.attrs).filter(([name]) => NAMES.has(name)));
  const content = left.isTextblock ? left.content : Fragment.from(left.children.map((child, at) => asItCame(child, came.child(at))));
  return left.type.create({ ...left.attrs, ...names }, content, left.marks);
};

/** A step that puts in what later steps that move nothing left there, so that no letter is written without its marks first. */
const asLeft = (step: Step, [came, left]: [Node, Node]): Step => {
  if (!(step instanceof ReplaceStep) || step.slice.size === 0) return step;
  const [was, now] = [came, left].map((doc) => doc.slice(step.from, step.from + step.slice.size));
  if (was === undefined || now === undefined || was.eq(now)) return step;
  const nodes = now.content.content.map((node, at) => (node.isInline ? node : asItCame(node, was.content.child(at))));
  return new ReplaceStep(step.from, step.to, new Slice(Fragment.from(nodes), now.openStart, now.openEnd));
};

/** Each step of some edits, with the document after it. */
const stepsOf = (edits: readonly Transform[]): { step: Step; now: Node }[] =>
  edits.flatMap(({ steps, docs, doc }) => steps.map((step, at) => ({ step, now: docs[at + 1] ?? doc })));

/** The document after the last of the steps that follow one and move nothing. */
const leftBy = (steps: readonly { step: Step; now: Node }[], at: number): Node | undefined => {
  const next = steps.findIndex(({ step }, other) => other > at && step.getMap() !== StepMap.empty);
  return steps[(next === -1 ? steps.length : next) - 1]?.now;
};

/** What writes each step of some edits. */
const writesOfSteps = (text: Y.Text, { edits, moves, most }: Editing): TextWrite[][] => {
  const steps = stepsOf(edits);
  let now = edits[0]?.before;
  return steps.map((each, at) => {
    const was = now ?? each.now;
    const step = asLeft(each.step, [each.now, leftBy(steps, at) ?? each.now]);
    now = step.apply(was).doc ?? each.now;
    return isWhole(step, was) ? wholeWrites(text, { step, doc: was, moves }) : stepWrites(text, { was, now, map: step.getMap(), moves, most });
  });
};

/** What writes some edits step by step. */
export const stepsWrites = (text: Y.Text, editing: Editing): TextWrite[] => writesOfSteps(text, editing).flat();

/** What writes each of some edits step by step. */
export const writesOfEach = (text: Y.Text, editing: Editing): TextWrite[][] => {
  const writes = writesOfSteps(text, editing);
  return editing.edits.map(({ steps }) => writes.splice(0, steps.length).flat());
};
