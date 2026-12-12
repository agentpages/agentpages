import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { idsAt, type Rewritten } from "./again.js";
import { isChip } from "./chips.js";
import { insertWords } from "./flat.js";

/**
 * Puts an atom in the place of another letter or atom of the text. Yjs cannot change an atom, so a chip of the same kind
 * is returned as the old one again: two people who change one chip at once leave one chip.
 */
export const atomPut = (text: Y.Text, [at, was, now]: [number, Node | null | undefined, Node]): Rewritten[] => {
  const old = idsAt(text, [at, 1]);
  text.delete(at, 1);
  insertWords(text, [at, now]);
  if (was?.type !== now.type || !isChip(now)) return [];
  const [before, after] = [old[0], idsAt(text, [at, 1])[0]];
  return before === undefined || after === undefined ? [] : [{ now: after, was: before }];
};
