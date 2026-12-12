import * as Y from "yjs";
import { lettersIn } from "../model/again.js";
import { lengthOf, runsIn } from "../model/flat.js";
import { keysIn } from "../model/pieces.js";

/** What the rows and cells that a merge brought are found by. */
export const broughtIn = (text: Y.Text, isNew: (id: Y.ID) => boolean): Set<string> => {
  const runs = runsIn(text);
  const places = new Set(lettersIn(text, ({ content }) => content instanceof Y.ContentType).filter(({ id }) => isNew(id)).map(({ at }) => at));
  return new Set(keysIn(runs).filter((_, at) => runs.slice(at, at + 1).some(({ start, ops }) => places.has(start + lengthOf(ops)))));
};
