import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { sayAgain, yjsOf } from "./again.js";
import { spansWritten } from "./cover.js";
import type { Moves } from "./held.js";
import { movedIn } from "./paired.js";
import type { YjsWrite } from "./writing.js";

/** What says what cannot be seen in a text that a change was written into: which blocks it moved, and then which letters have spans. */
export const changeSaid = function* (text: Y.Text, { moves, was, now }: { moves: Moves; was: Node; now: Node }): Generator<YjsWrite> {
  yield* sayAgain(yjsOf(text), movedIn(moves));
  yield* spansWritten(text, [was, now]);
};
