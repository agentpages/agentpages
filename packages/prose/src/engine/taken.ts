import type * as Y from "yjs";
import { yjsOf } from "../model/again.js";
import { covered, cutOut } from "../model/cover.js";
import { allWritten, AT_ONCE } from "../model/writing.js";
import type { Astray } from "./authors.js";
import { standingIn } from "./contested.js";
import type { Unproven } from "./reproposed.js";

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
