import type { Fragment, Node } from "prosemirror-model";
import type * as Y from "yjs";
import { idsAt, type Rewritten } from "./again.js";
import { isChip } from "./chips.js";
import { insertWords } from "./flat.js";

/** What stands at each place of some words. */
const placesOf = (words: Fragment): Node[] => words.content.flatMap((node) => Array.from({ length: node.nodeSize }, () => node));

/**
 * Puts words in the place of others in the text. Yjs cannot change an atom, so a chip that takes the place of one of the
 * same kind is returned as that one again: two people who change one chip at once leave one chip.
 */
export const wordsPut = (text: Y.Text, [at, was, now]: [number, Fragment, Fragment]): Rewritten[] => {
  const old = idsAt(text, [at, was.size]);
  text.delete(at, was.size);
  now.content.reduce((place, words) => insertWords(text, [place, words]), at);
  if (was.size !== now.size) return [];
  const [ids, before] = [idsAt(text, [at, now.size]), placesOf(was)];
  return placesOf(now).flatMap((node, offset): Rewritten[] => {
    const [id, replaced] = [ids[offset], old[offset]];
    return id !== undefined && replaced !== undefined && isChip(node) && before[offset]?.type === node.type ? [{ now: id, was: replaced }] : [];
  });
};
