import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { idsAt, sayAgain, yjsOf } from "./again.js";
import { isChip } from "./chips.js";
import { insertWords } from "./flat.js";

/**
 * Puts an atom in the place of another letter or atom of the text. Yjs cannot change an atom, so a chip of the same kind
 * is said to be the old one again: two people who change one chip at once leave one chip.
 */
export const atomPut = (text: Y.Text, [at, was, now]: [number, Node | null | undefined, Node]): void => {
  const old = idsAt(text, [at, 1]);
  text.delete(at, 1);
  insertWords(text, [at, now]);
  if (was?.type !== now.type || !isChip(now)) return;
  const [before, after] = [old[0], idsAt(text, [at, 1])[0]];
  if (before !== undefined && after !== undefined) sayAgain(yjsOf(text), [{ now: after, was: before }]);
};
