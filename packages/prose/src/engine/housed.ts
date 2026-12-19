import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { lettersIn, yjsOf } from "../model/again.js";
import { type Housed, housedIn } from "../model/homes.js";
import { spansOf } from "../model/spans.js";
import { isThreadLaterThan } from "../model/wanted.js";

/** Whether an update brings or removes a marker. */
const isOfMarkers = (text: Y.Text, update: Uint8Array): boolean => {
  const { structs, ds } = Y.decodeUpdate(update);
  const brings = structs.some((struct) => struct instanceof Y.Item && struct.content instanceof Y.ContentType);
  return brings || lettersIn(text, ({ content }) => content instanceof Y.ContentType).some(({ id }) => Y.isDeleted(ds, id));
};

/** The threads on blocks, tables, rows and cells that an update can take off them, and what each is on. */
export const housedBefore = (text: Y.Text, update: Uint8Array): Housed[] => (spansOf(yjsOf(text)).size > 0 && isOfMarkers(text, update) ? housedIn(text) : []);

/** The threads of a text that began after an earlier document, and what those on blocks, tables, rows and cells are on. */
export const laterIn = (text: Y.Text, then: Node): { isLater: ReturnType<typeof isThreadLaterThan>; housed: Housed[] } => {
  const isLater = isThreadLaterThan(then);
  return { isLater, housed: housedIn(text).filter(([, thread]) => isLater(thread)) };
};
