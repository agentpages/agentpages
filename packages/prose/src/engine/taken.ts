import type * as Y from "yjs";
import { covered, cutOut } from "../model/cover.js";
import { allWritten, AT_ONCE } from "../model/writing.js";
import type { Astray } from "./authors.js";
import type { Unproven } from "./reproposed.js";

/** Takes back what is said in the name of an author who did not say it of these letters. */
export const astrayTaken = (yjs: Y.Doc, astray: readonly Astray[]): void => {
  for (const { span, ids } of astray) allWritten(yjs, [cutOut(yjs, { span, ids, over: null }), AT_ONCE]);
};

/** Proposes in the name of who wrote them the letters that nobody can tell any more to be those that someone else proposed. */
export const unprovenTaken = (yjs: Y.Doc, unproven: readonly Unproven[]): void => {
  for (const { span, ids } of unproven) allWritten(yjs, [cutOut(yjs, { span, ids, over: null }), AT_ONCE]);
  for (const { own, ids } of unproven) allWritten(yjs, [covered(yjs, [own, ids]), AT_ONCE]);
};
