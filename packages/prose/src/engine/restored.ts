import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { type Rewritten, type Letter, lettersIn, sayAgain } from "../model/again.js";
import { onceEach } from "../model/copies.js";
import { spansWritten } from "../model/cover.js";
import { lengthOf, type Run, runsIn } from "../model/flat.js";
import { keysIn } from "../model/pieces.js";
import { documentIn, textOf } from "./fold.js";
import { written } from "./write.js";

/** The runs of a text that have a marker, and what each is found by. */
const keyedIn = (text: Y.Text): [string, Run][] => {
  const runs = runsIn(text);
  const keys = keysIn(runs);
  return runs.flatMap((run, at): [string, Run][] => (run.marker === null ? [] : [[keys[at] ?? "", run]]));
};

const lettersAt = (text: Y.Text): Map<number, Letter> => new Map(lettersIn(text).map((letter) => [letter.at, letter]));

/** The letters and markers that stand at the places of those of an earlier text, in what both have. A block is restored letter for letter. */
const standingIn = (now: Y.Text, earlier: Y.Text): Rewritten[] => {
  const [was, is, before] = [lettersAt(earlier), lettersAt(now), new Map(keyedIn(earlier))];
  return keyedIn(now).flatMap(([key, run]) => {
    const old = before.get(key);
    if (old === undefined) return [];
    return Array.from({ length: lengthOf(run.ops) + 1 }, (_, offset): Rewritten[] => {
      const [past, present] = [was.get(old.start + offset), is.get(run.start + offset)];
      return past === undefined || present === undefined ? [] : [{ now: present.id, was: past.id }];
    }).flat();
  });
};

/** Makes a document what an earlier one was, says of the letters it writes again which they are and which spans they have, and leaves one of each. */
export const restoreWritten = (yjs: Y.Doc, [now, past]: [Node, Y.Doc]): void => {
  const first = Y.getState(yjs.store, yjs.clientID);
  const then = documentIn(past);
  written(yjs, [now, then]);
  sayAgain(yjs, standingIn(textOf(yjs), textOf(past)).filter(({ now: { client, clock } }) => client === yjs.clientID && clock >= first));
  spansWritten(textOf(yjs), [now, then]);
  onceEach(textOf(yjs));
};
