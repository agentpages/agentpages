import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step, type Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import type { Piece } from "./pieces.js";
import { heldAt, type HeldPiece, type Moves, noMoves } from "./held.js";
import { isWhole, wholeWrites } from "./moves.js";
import { isMove, movedParts, movedWrites } from "./moving.js";
import { stepWrites } from "./steps.js";
import { type EditsOutcome, outcomeOf } from "./survived.js";
import { canMove, tableWrites } from "./tables/written.js";
import { bytesIn, ENTRY, type TextWrite, tooLargeIn, type TooLarge } from "./writing.js";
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

/** Whether some writes fit in one change with an entry for each that says what it writes again, so that no letters come before what says that they are copies. */
const isOneChange = (writes: readonly TextWrite[], most: number): boolean => bytesIn(writes) + writes.length * ENTRY <= most;

/**
 * What writes some edits as several changes, which is nothing when they leave the document as it was. Each change says which letters it writes again, and a table is written by
 * what the edits came to, for between two steps of them it needs not be whole.
 */
const cutWrites = (text: Y.Text, [editing, hasTables]: [Editing, boolean]): TextWrite[] => {
  const ends = endsOf(editing.edits);
  const outcome = ends === null ? null : outcomeOf(ends, editing.edits);
  if (outcome === null) return [];
  editing.moves.before = goingOf(text, outcome);
  const change = { ...outcome, moves: editing.moves, most: editing.most };
  const sides: [Piece[], Piece[]] = [outcome.was, outcome.now];
  const parts = movedParts(sides, outcome.stay);
  if (isMove(sides, parts) && canMove(sides)) return movedWrites(text, { ...change, parts });
  return hasTables ? (tableWrites(text, change) ?? piecesWrites(text, change)) : stepsWrites(text, editing);
};

/** What writes each of some edits step by step. */
const writesOfEach = (text: Y.Text, editing: Editing): TextWrite[][] => editing.edits.map((edit) => stepsWrites(text, { ...editing, edits: [edit] }));

/** Whether some writes are of rows of a table. */
const isOfTable = (writes: readonly TextWrite[]): boolean => writes.some(({ whole }) => whole !== undefined);

/** What writes some edits. Those before the first of a table are written on their own, so that a block they split keeps its letters. */
export const editsWrites = function* (text: Y.Text, editing: Editing): Generator<TextWrite> {
  const each = writesOfEach(text, editing);
  if (isOneChange(each.flat(), editing.most)) {
    yield* each.flat();
    return;
  }
  const lead = Math.max(0, each.findIndex(isOfTable));
  if (lead > 0) yield* cutWrites(text, [{ ...editing, edits: editing.edits.slice(0, lead) }, false]);
  yield* cutWrites(text, [{ ...editing, edits: editing.edits.slice(lead) }, each.some(isOfTable)]);
};

/** Whether a step writes letters in one block, as typing does. */
const isInBlock = (step: Step, doc: Node): boolean => {
  if (!(step instanceof ReplaceStep) || step.slice.openStart + step.slice.openEnd > 0) return false;
  const from = doc.resolve(step.from);
  return from.parent.isTextblock && from.sameParent(doc.resolve(step.to)) && step.slice.content.content.every(({ isInline }) => isInline);
};

/** Whether an edit only writes letters in one block. However many they are, they can be written. */
export const isTyping = ({ steps, docs, doc }: Transform): boolean => steps.every((step, at) => isInBlock(step, docs[at] ?? doc));

/** What of some edits cannot be written with no change above so many bytes, if anything cannot. */
export const tooLargeOf = (text: Y.Text, [edits, most]: [readonly Transform[], number]): TooLarge | undefined => {
  const editing = { edits, moves: noMoves(), most };
  const each = writesOfEach(text, editing);
  return isOneChange(each.flat(), most) ? undefined : tooLargeIn(cutWrites(text, [editing, each.some(isOfTable)]), most);
};
