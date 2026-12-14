import * as Y from "yjs";
import { lettersIn } from "../model/again.js";
import { markerAt } from "../model/flat.js";
import { keysIn } from "../model/pieces.js";

/** What the rows and cells that a merge brought are found by. */
export const broughtIn = (text: Y.Text, isNew: (id: Y.ID) => boolean): Set<string> => {
  const markers = lettersIn(text, ({ content }) => content instanceof Y.ContentType).flatMap(({ id, at }) => markerAt(text, at).map((marker) => ({ marker, isNew: isNew(id) })));
  return new Set(keysIn(markers.map(({ marker }) => marker)).filter((_, at) => markers.slice(at, at + 1).some(({ isNew: brought }) => brought)));
};
