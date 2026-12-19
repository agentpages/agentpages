import type * as Y from "yjs";
import { keyOf, lettersIn, yjsOf } from "../model/again.js";
import { covered, cutOut } from "../model/cover.js";
import { allWritten, AT_ONCE } from "../model/writing.js";
import type { Astray } from "./authors.js";
import { rootsOf } from "../model/roots.js";
import type { Unproven } from "./reproposed.js";

/** Tells which letters of a text stand, whichever copy of them. */
const standingIn = (text: Y.Text): ((id: Y.ID) => boolean) => {
  const rootOf = rootsOf(yjsOf(text));
  const standing = new Set(lettersIn(text).map(({ id }) => keyOf(rootOf(id))));
  return (id) => standing.has(keyOf(id));
};

/** Takes back what is said in the name of an author who did not say it of these letters. */
export const astrayTaken = (yjs: Y.Doc, astray: readonly Astray[]): void => {
  for (const { span, ids } of astray) allWritten(yjs, [cutOut(yjs, { span, ids, over: null }), AT_ONCE]);
};

/** Proposes in the name of who wrote them the letters that nobody can tell any more to be those that someone else proposed. */
export const unprovenTaken = (text: Y.Text, unproven: readonly Unproven[]): void => {
  if (unproven.length === 0) return;
  const [yjs, isStanding] = [yjsOf(text), standingIn(text)];
  const there = unproven.map((each) => ({ ...each, ids: each.ids.filter(isStanding) })).filter(({ ids }) => ids.length > 0);
  for (const { span, ids } of there) allWritten(yjs, [cutOut(yjs, { span, ids, over: null }), AT_ONCE]);
  for (const { own, ids } of there) allWritten(yjs, [covered(yjs, [own, ids]), AT_ONCE]);
};
