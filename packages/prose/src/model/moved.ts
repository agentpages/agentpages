import type { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { lettersAt, yjsOf } from "./again.js";
import { othersOf, type LetterRead, takenOut } from "./copies.js";
import { editsWrites, endsOf } from "./edits.js";
import { cutToFit } from "./fitted.js";
import { noMoves } from "./held.js";
import { changeSaid } from "./said.js";
import type { Editing } from "./stepwise.js";
import { allWritten, type TextWrite, type YjsWrite, type Writing } from "./writing.js";

/** What writes some edits, and says which blocks they moved and which letters have spans. */
const saidWrites = function* (text: Y.Text, editing: Editing): Generator<TextWrite> {
  yield* editsWrites(text, editing);
  const ends = endsOf(editing.edits);
  if (ends !== null) yield* changeSaid(text, { moves: editing.moves, was: ends[0], now: ends[1] });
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
    for (const write of saidWrites(text, { edits, moves: noMoves(), most: writing.most })) {
      const taken = write.takes === undefined ? [] : lettersAt(text, write.takes);
      gone.push(taken);
      yield* cutToFit(text, { write, taken, most: writing.most });
    }
    const others = othersOf(text, { gone: gone.flat(), isNew: ({ client, clock }) => client === yjs.clientID && clock >= first });
    isRid = others.length > 0;
    yield* takenOut(text, others);
  };
  allWritten(yjs, [writes(), writing]);
  return isRid;
};
