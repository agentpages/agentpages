import * as Y from "yjs";
import { lettersIn } from "../model/again.js";
import { lengthOf, runsIn } from "../model/flat.js";
import { keysIn } from "../model/pieces.js";

/** What the rows and cells that a merge brought are found by. */
export const broughtIn = (text: Y.Text, isNew: (id: Y.ID) => boolean): Set<string> => {
  const markers = runsIn(text).flatMap(({ marker, start, ops }) => (marker === null ? [] : [{ marker, at: start + lengthOf(ops) }]));
  const places = new Set(lettersIn(text, ({ content }) => content instanceof Y.ContentType).filter(({ id }) => isNew(id)).map(({ at }) => at));
  const kept = new Set(markers.map(({ at: place }, at) => (places.has(place) ? at : undefined)));
  return new Set(keysIn(markers.map(({ marker }) => marker)).filter((_, at) => kept.has(at)));
};
