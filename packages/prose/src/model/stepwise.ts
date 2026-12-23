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

/** A block with what the steps after the one that put it in left in it, but as it came. What is in it is found by that too. */
const asItCame = (left: Node, came: Node): Node => {
  const content = left.isTextblock ? left.content : Fragment.from(left.children.map((child, at) => asItCame(child, came.child(at))));
  return left.type.create(came.attrs, content, left.marks);
};

/** A step that puts in what later steps that move nothing left there, so that no letter is written without its marks first. */
const asLeft = (step: Step, [came, left]: [Node, Node]): Step => {
  if (!(step instanceof ReplaceStep)) return step;
  const [was, now] = [came.slice(step.from, step.from + step.slice.size), left.slice(step.from, step.from + step.slice.size)];
  const nodes = now.content.content.map((node, at) => (node.isInline ? node : asItCame(node, was.content.child(at))));
  return new ReplaceStep(step.from, step.to, new Slice(Fragment.from(nodes), now.openStart, now.openEnd));
};

/** Each step of some edits, with the document after it. */
const stepsOf = (edits: readonly Transform[]): { step: Step; now: Node }[] =>
  edits.flatMap(({ steps, docs, doc }) => steps.map((step, at) => ({ step, now: docs[at + 1] ?? doc })));

/** The document after the last of the steps that follow one and move nothing. */
const leftBy = (steps: readonly { step: Step; now: Node }[], [{ now }, at]: [{ now: Node }, number]): Node => {
  const later = steps.slice(at + 1);
  const next = later.findIndex(({ step }) => step.getMap() !== StepMap.empty);
  return later.slice(0, next === -1 ? later.length : next).reduce((_, step) => step.now, now);
};

/** What writes each step of some edits. */
const writesOfSteps = (text: Y.Text, { edits, moves, most }: Editing): TextWrite[][] => {
  const steps = stepsOf(edits);
  let now = edits[0]?.before;
  return steps.map((each, at) => {
    const was = now ?? each.now;
    const step = asLeft(each.step, [each.now, leftBy(steps, [each, at])]);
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
