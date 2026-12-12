import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step, type Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import { blocksBetween } from "./between.js";
import { startOf } from "./flat.js";
import { isWhole, type Moves, noMoves, wholeWrites } from "./moves.js";
import { stepWrites } from "./steps.js";
import { blocksWrites } from "./tables/written.js";
import { areWithin, bytesIn, type TextWrite } from "./writing.js";

/** Some edits, each on the document that the one before it left, and how to write them. */
export interface Editing {
  edits: readonly Transform[];
  moves: Moves;
  /** The most bytes that one change is to take. */
  most: number;
}

/** What writes some edits step by step. */
const stepsWrites = (text: Y.Text, { edits, moves, most }: Editing): TextWrite[] =>
  edits.flatMap(({ steps, docs, doc }) =>
    steps.flatMap((step, at) => {
      const [was, now] = [docs[at] ?? doc, docs[at + 1] ?? doc];
      return isWhole(step, was) ? wholeWrites(text, { step, doc: was, moves }) : stepWrites(text, { was, now, map: step.getMap(), moves, most });
    }));

/** The document before some edits, and the one after them. */
export const endsOf = (edits: readonly Transform[]): [Node, Node] | null => {
  const [first, last] = [edits[0], edits.at(-1)];
  return first === undefined || last === undefined ? null : [first.before, last.doc];
};

/**
 * What writes some edits. Those of a table that are too large for one change are written by what they came to, for
 * between two steps of them no table needs to be whole.
 */
export const editsWrites = (text: Y.Text, editing: Editing): TextWrite[] => {
  const writes = stepsWrites(text, editing);
  if (bytesIn(writes) <= editing.most || writes.every(({ whole }) => whole === undefined)) return writes;
  const ends = endsOf(editing.edits);
  const between = ends === null ? null : blocksBetween(ends[0], ends[1]);
  if (ends === null || between === null) return writes;
  return blocksWrites(text, { at: startOf(ends[0].children.slice(0, between.first)), blocks: between.blocks, moves: editing.moves, most: editing.most });
};

/** Whether a step writes letters in one block, as typing does. */
const isInBlock = (step: Step, doc: Node): boolean => {
  if (!(step instanceof ReplaceStep) || step.slice.openStart + step.slice.openEnd > 0) return false;
  const from = doc.resolve(step.from);
  return from.parent.isTextblock && from.sameParent(doc.resolve(step.to)) && step.slice.content.content.every(({ isInline }) => isInline);
};

/** Whether what an editor did can be written with no change above so many bytes. Letters always can, however many. */
export const canWrite = (text: Y.Text, [edit, most]: [Transform, number]): boolean =>
  edit.steps.every((step, at) => isInBlock(step, edit.docs[at] ?? edit.doc)) || areWithin(editsWrites(text, { edits: [edit], moves: noMoves(), most }), most);
