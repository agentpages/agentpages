import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { lettersAt, sayAgain, yjsOf } from "./again.js";
import { othersOf, type LetterRead, takenOut } from "./copies.js";
import { spansWritten } from "./cover.js";
import { isWhole, type Moves, noMoves, wholeWrites } from "./moves.js";
import { movedIn } from "./paired.js";
import { stepWrites } from "./steps.js";
import { allWritten, type TextWrite, type YjsWrite, type Writing } from "./writing.js";

/** What says what cannot be seen in a text that a change was written into: which blocks it moved, and then which letters have spans. */
export const changeSaid = function* (text: Y.Text, { moves, was, now }: { moves: Moves; was: Node; now: Node }): Generator<YjsWrite> {
  yield* sayAgain(yjsOf(text), movedIn(moves));
  yield* spansWritten(text, [was, now]);
};

/** What writes one edit, step by step, and says which blocks it moved and which letters have spans. */
const editWrites = function* (text: Y.Text, { steps, docs, before, doc }: Transform): Generator<TextWrite> {
  const moves = noMoves();
  for (const [at, step] of steps.entries()) {
    const [was, now] = [docs[at] ?? doc, docs[at + 1] ?? doc];
    yield* isWhole(step, was) ? wholeWrites(text, { step, doc: was, moves }) : stepWrites(text, { was, now, map: step.getMap(), moves });
  }
  yield* changeSaid(text, { moves, was: before, now: doc });
};

/** What writes some edits, each on the document that the one before it left. */
const editsWrites = function* (text: Y.Text, edits: readonly Transform[]): Generator<TextWrite> {
  for (const edit of edits) yield* editWrites(text, edit);
};

/**
 * Writes into a text what an editor did. What that took away then goes with every copy of it. Returns whether copies
 * went that the editor still shows.
 */
export const stepsWritten = (text: Y.Text, [edits, writing]: [readonly Transform[], Writing]): boolean => {
  const yjs = yjsOf(text);
  const [first, gone]: [number, LetterRead[][]] = [Y.getState(yjs.store, yjs.clientID), []];
  let isRid = false;
  const writes = function* (): Generator<YjsWrite> {
    for (const write of editsWrites(text, edits)) {
      if (write.takes !== undefined) gone.push(lettersAt(text, write.takes));
      yield write;
    }
    const others = othersOf(text, { gone: gone.flat(), isNew: ({ client, clock }) => client === yjs.clientID && clock >= first });
    isRid = others.length > 0;
    yield* takenOut(text, others);
  };
  allWritten(yjs, [writes(), writing]);
  return isRid;
};
