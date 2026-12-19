import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { sayAgain, yjsOf } from "./again.js";
import { spansWritten } from "./spanned.js";
import { editsWrites, endsOf } from "./edits.js";
import type { Moves } from "./held.js";
import { movedIn } from "./paired.js";
import type { Editing } from "./stepwise.js";
import { asTextWrite, noting, type TextWrite, type YjsWrite } from "./writing.js";

/** What says what cannot be seen in a text that a change was written into: which blocks it moved, and then which letters have spans. */
export const changeSaid = function* (text: Y.Text, { moves, was, now }: { moves: Moves; was: Node; now: Node }): Generator<YjsWrite> {
  yield* sayAgain(yjsOf(text), movedIn(text, moves));
  yield* spansWritten(text, { was, now });
};

/** What writes some edits, and says which blocks they moved and then which letters have spans. */
export const saidWrites = function* (text: Y.Text, [editing, closing]: [Editing, () => void]): Generator<TextWrite> {
  yield* editsWrites(text, editing);
  yield* sayAgain(yjsOf(text), movedIn(text, editing.moves)).map(asTextWrite);
  yield noting(closing);
  const ends = endsOf(editing.edits);
  if (ends === null) return;
  for (const write of spansWritten(text, { was: ends[0], now: ends[1] })) yield asTextWrite(write);
};
