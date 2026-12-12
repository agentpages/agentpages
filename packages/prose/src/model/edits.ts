import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step, type Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import { heldAt, type HeldPiece, type Moves, noMoves } from "./held.js";
import { isWhole, wholeWrites } from "./moves.js";
import { stepWrites } from "./steps.js";
import { type EditsOutcome, outcomeOf } from "./survived.js";
import { tableWrites } from "./tables/written.js";
import { areWithin, bytesIn, type TextWrite } from "./writing.js";
import { piecesWrites } from "./written.js";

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

/** What goes of a text, by what it is found by if it comes back. */
const goingOf = (text: Y.Text, { at, was, stay }: EditsOutcome): ReadonlyMap<string, HeldPiece> =>
  new Map(heldAt(text, [at, was]).flatMap((held): [string, HeldPiece][] => (stay.has(held.piece.key) ? [] : [[held.piece.key, held]])));

/**
 * What writes some edits. When that is too large for one change, each change says which letters it writes again, and a
 * table is written by what the edits came to, for between two steps of them it needs not be whole.
 */
export const editsWrites = (text: Y.Text, editing: Editing): TextWrite[] => {
  const writes = stepsWrites(text, editing);
  const ends = endsOf(editing.edits);
  const outcome = bytesIn(writes) <= editing.most || ends === null ? null : outcomeOf(ends, editing.edits);
  if (outcome === null) return writes;
  editing.moves.before = goingOf(text, outcome);
  if (writes.every(({ whole }) => whole === undefined)) return stepsWrites(text, editing);
  const change = { ...outcome, moves: editing.moves, most: editing.most };
  return tableWrites(text, change) ?? piecesWrites(text, change);
};

/** Whether a step writes letters in one block, as typing does. */
const isInBlock = (step: Step, doc: Node): boolean => {
  if (!(step instanceof ReplaceStep) || step.slice.openStart + step.slice.openEnd > 0) return false;
  const from = doc.resolve(step.from);
  return from.parent.isTextblock && from.sameParent(doc.resolve(step.to)) && step.slice.content.content.every(({ isInline }) => isInline);
};

/** Whether an edit only writes letters in one block. However many they are, they can be written. */
export const isTyping = ({ steps, docs, doc }: Transform): boolean => steps.every((step, at) => isInBlock(step, docs[at] ?? doc));

/** Whether some edits can be written with no change above so many bytes. */
export const canWrite = (text: Y.Text, [edits, most]: [readonly Transform[], number]): boolean => areWithin(editsWrites(text, { edits, moves: noMoves(), most }), most);
