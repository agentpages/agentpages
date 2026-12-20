import * as Y from "yjs";
import { lettersIn } from "../model/again.js";
import { markersIn } from "../model/flat.js";
import { keysIn } from "../model/pieces.js";

/** What the rows and cells that a merge brought are found by. */
export const broughtIn = (text: Y.Text, isNew: (id: Y.ID) => boolean): Set<string> => {
  const places = new Set(lettersIn(text, ({ content }) => content instanceof Y.ContentType).filter(({ id }) => isNew(id)).map(({ at }) => at));
  return new Set(keysIn(markersIn(text)).filter(({ item: { at } }) => places.has(at)).map(({ key }) => key));
};
