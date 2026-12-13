import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { lettersAt, sayAgain, yjsOf } from "./again.js";
import { othersOf, type LetterRead, takenOut } from "./copies.js";
import { spansWritten } from "./cover.js";
import { type Editing, editsWrites, endsOf } from "./edits.js";
import { type Moves, noMoves } from "./held.js";
import { movedIn } from "./paired.js";
import { ITEM } from "./weight.js";
import { allWritten, bytesIn, bytesOf, deleted, ENTRY, type TextWrite, type YjsWrite, type Writing } from "./writing.js";

/** What says what cannot be seen in a text that a change was written into: which blocks it moved, and then which letters have spans. */
export const changeSaid = function* (text: Y.Text, { moves, was, now }: { moves: Moves; was: Node; now: Node }): Generator<YjsWrite> {
  yield* sayAgain(yjsOf(text), movedIn(moves));
  yield* spansWritten(text, [was, now]);
};

/** What writes some edits, and says which blocks they moved and which letters have spans. */
const saidWrites = function* (text: Y.Text, editing: Editing): Generator<TextWrite> {
  yield* editsWrites(text, editing);
  const ends = endsOf(editing.edits);
  if (ends !== null) yield* changeSaid(text, { moves: editing.moves, was: ends[0], now: ends[1] });
};

const isAfter = ({ client, clock }: Y.ID, last: Y.ID | undefined): boolean => last?.client === client && last.clock + 1 === clock;

/** What JSON puts around a text. */
const QUOTES = 2;

/** What it takes to bring back each of some letters in a row: what it says, and an item and an entry where it does not go on from the one before. */
const weightsOf = (taken: readonly LetterRead[]): number[] =>
  taken.map(({ id, letter }, at) => bytesOf(letter) - QUOTES + (isAfter(id, taken[at - 1]?.id) ? 0 : ITEM + ENTRY));

/** How many letters in a row go in each part, so that bringing back none of them takes more than so many bytes, and what it takes. */
const partsOf = (taken: readonly LetterRead[], most: number): { length: number; bytes: number }[] => {
  const parts: { length: number; bytes: number }[] = [];
  for (const weight of weightsOf(taken)) {
    const last = parts.at(-1);
    if (last === undefined || last.bytes + weight > most) parts.push({ length: 1, bytes: weight });
    else Object.assign(last, { length: last.length + 1, bytes: last.bytes + weight });
  }
  return parts;
};

/** What takes letters of a block out, in parts that an undo can bring back one by one. What is written at once stays so. */
const cutToFit = (text: Y.Text, { write, taken, most }: { write: TextWrite; taken: readonly LetterRead[]; most: number }): TextWrite[] => {
  const { takes, block, whole } = write;
  if (takes === undefined || block === undefined || whole !== undefined || takes[1] < 2) return [write];
  const parts = partsOf(taken, most);
  block.bytes += bytesIn(parts) - write.bytes;
  return parts.flatMap(({ length, bytes }) => deleted(text, [takes[0], length]).map((part) => Object.assign(part, { bytes, block })));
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
