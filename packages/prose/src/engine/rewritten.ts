import type * as Y from "yjs";
import { isSince, lettersIn, nextOf, type Rewritten, sayAgain, yjsOf } from "../model/again.js";
import { takenIn } from "../model/roots.js";
import { allWritten, AT_ONCE } from "../model/writing.js";

/** The letters, atoms and markers of a text beside those of an earlier one that reads the same, letter for letter. */
const standingIn = (now: Y.Text, earlier: Y.Text): Rewritten[] => {
  const letters = lettersIn(now);
  return lettersIn(earlier).flatMap(({ id }, at) => letters.slice(at, at + 1).map((letter) => ({ now: letter.id, was: id })));
};

/** The letters that were written since one was the next, each with the one of an earlier text that it is. None is a marker that another block has by now. */
const rewrittenIn = (text: Y.Text, { past, since }: { past: Y.Text; since: Y.ID }): Rewritten[] => {
  const [isNew, isTaken] = [isSince(since), takenIn(text)];
  return standingIn(text, past).filter(({ now, was }) => isNew(now) && !isTaken(was));
};

/** Writes what a text was earlier, and says of the letters that it writes again which of those they are. */
export const sayingAgain = (text: Y.Text, { past, write }: { past: Y.Text; write: () => void }): void => {
  const yjs = yjsOf(text);
  const since = nextOf(yjs);
  write();
  allWritten(yjs, [sayAgain(yjs, rewrittenIn(text, { past, since })), AT_ONCE]);
};
