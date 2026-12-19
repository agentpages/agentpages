import type { Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import { isSince, lettersAt, nextOf, yjsOf } from "./again.js";
import { type LetterRead, othersOf, takenOut } from "./copies.js";
import { cutToFit } from "./fitted.js";
import { noMoves } from "./held.js";
import { puttingIn } from "./puts.js";
import { saidWrites } from "./said.js";
import { allWritten, type Writing, type YjsWrite } from "./writing.js";

/**
 * Writes into a text what an editor did, and at once which spans its new letters have. What it took away then goes with
 * every copy of it. Returns whether copies went that the editor still shows.
 */
export const stepsWritten = (text: Y.Text, [edits, writing]: [readonly Transform[], Writing]): boolean => {
  const yjs = yjsOf(text);
  const [since, { noted, closing }] = [nextOf(yjs), puttingIn(yjs)];
  const gone: LetterRead[][] = [];
  let rid = 0;
  const writes = function* (): Generator<YjsWrite> {
    for (const write of saidWrites(text, [{ edits, moves: noMoves(text), most: writing.most }, closing])) {
      const taken = write.takes === undefined ? [] : lettersAt(text, write.takes);
      gone.push(taken);
      yield* cutToFit(text, { write, taken, most: writing.most }).map(noted);
    }
    const others = othersOf(text, { gone: gone.flat(), isNew: isSince(since) });
    rid = others.length;
    yield* takenOut(text, others);
  };
  allWritten(yjs, [writes(), { ...writing, closing }]);
  return rid > 0;
};
