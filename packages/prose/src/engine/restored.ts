import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { type Rewritten, lettersIn, sayAgain } from "../model/again.js";
import { documentIn, textOf } from "./fold.js";
import { written } from "./write.js";

/** The letters of a text beside those of an earlier one that reads the same, letter for letter. */
const standingIn = (now: Y.Text, earlier: Y.Text): Rewritten[] => {
  const letters = lettersIn(now);
  return lettersIn(earlier).flatMap(({ id }, at) => letters.slice(at, at + 1).map((letter) => ({ now: letter.id, was: id })));
};

/** Makes a document what an earlier one was, and says of the letters it writes again which they are. */
export const restoreWritten = (yjs: Y.Doc, [now, past]: [Node, Y.Doc]): void => {
  const first = Y.getState(yjs.store, yjs.clientID);
  written(yjs, [now, documentIn(past)]);
  sayAgain(yjs, standingIn(textOf(yjs), textOf(past)).filter(({ now: { client, clock } }) => client === yjs.clientID && clock >= first));
};
