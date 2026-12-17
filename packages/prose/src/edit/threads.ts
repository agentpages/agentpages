import type { Mark, Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { rewordingsOf } from "../model/letters.js";
import { withAttrs } from "../model/places.js";
import { coversOf } from "../model/spans.js";
import type { LetterRange } from "./change.js";

const threadsOn = (node: Node | null): Mark[] => (node?.marks ?? []).filter(({ type }) => type.name === "comment");

/**
 * The threads that letters have which come in the place of a range of a block: those of the letters on both sides, and
 * those that all the letters in the range had and one beside it still has.
 */
export const threadsAcross = (doc: Node, { from, to }: LetterRange): Mark[] => {
  const [before, after] = [threadsOn(doc.resolve(from).nodeBefore), threadsOn(doc.resolve(to).nodeAfter)];
  const gone = doc.slice(from, to).content.content.map(threadsOn);
  const isOnAll = (thread: Mark): boolean => gone.length > 0 && gone.every((threads) => thread.isInSet(threads));
  return [...before.filter((thread) => thread.isInSet(after) || isOnAll(thread)), ...after.filter((thread) => !thread.isInSet(before) && isOnAll(thread))];
};

/** A text written anew in the place of another, with the threads that were on the letters that stay, and those that what is new between them takes. */
const withThreadsOnWords = (now: Node, was: Node): Node => {
  const edit = new Transform(now.type.schema.node("doc", null, [now]));
  const put = (from: number, { length, threads }: { length: number; threads: readonly Mark[] }): void => {
    for (const thread of threads) edit.addMark(1 + from, 1 + from + length, thread);
  };
  let [next, shift] = [0, 0];
  const keep = (end: number): void => {
    for (; next < end; next += 1) put(next + shift, { length: 1, threads: threadsOn(was.nodeAt(next)) });
  };
  for (const { at, gone, come } of rewordingsOf(was.textContent, now.textContent)) {
    keep(at);
    next = at + gone.length;
    put(at + shift, { length: come.length, threads: threadsAcross(was, { from: at, to: next }) });
    shift += come.length - gone.length;
  }
  keep(was.content.size);
  return edit.doc.child(0);
};

/** A block written anew in the place of another, with the threads on that block and on its words. */
export const withThreads = (now: Node, was: Node): Node => {
  const threads = coversOf(was).filter(({ kind }) => kind === "comment");
  const block = now.isTextblock && was.isTextblock ? withThreadsOnWords(now, was) : now;
  return threads.length === 0 ? block : withAttrs(block, { spans: threads });
};
