import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { type Rewritten, lettersIn, sayAgain } from "../model/again.js";
import { spansWritten } from "../model/cover.js";
import { noMoves } from "../model/moves.js";
import { allWritten, AT_ONCE } from "../model/writing.js";
import { documentIn, textOf } from "./fold.js";
import { written } from "./write.js";

/** The letters, atoms and markers of a text beside those of an earlier one that reads the same, letter for letter. */
const standingIn = (now: Y.Text, earlier: Y.Text): Rewritten[] => {
  const letters = lettersIn(now);
  return lettersIn(earlier).flatMap(({ id }, at) => letters.slice(at, at + 1).map((letter) => ({ now: letter.id, was: id })));
};

/** Makes a document what an earlier one was, and says of the letters it writes again which they are, and which spans they have. */
export const restoreWritten = (yjs: Y.Doc, [now, past]: [Node, Y.Doc]): void => {
  const [first, then, text] = [Y.getState(yjs.store, yjs.clientID), documentIn(past), textOf(yjs)];
  written(yjs, { was: now, now: then, moves: noMoves() });
  const copies = standingIn(text, textOf(past)).filter(({ now: { client, clock } }) => client === yjs.clientID && clock >= first);
  allWritten(yjs, [sayAgain(yjs, copies), AT_ONCE]);
  allWritten(yjs, [spansWritten(text, [now, then]), AT_ONCE]);
};
