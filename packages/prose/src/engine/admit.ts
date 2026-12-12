import type { LiveVerdict } from "@agentpages/protocol";
import * as Y from "yjs";
import { type Again, againIn, againOf } from "../model/again.js";
import { blockOf, marksIn, Unreadable } from "../model/flat.js";
import { isComplete, textOf } from "./fold.js";
import { isOutOfPlace } from "./order.js";
import { type Broken, brokenBy } from "./repair.js";
import { type MergeEffect, touchedBy } from "./touched.js";

const isMarker = (text: Y.Text, type: unknown): boolean => type instanceof Y.Map && type.parent === text;

/** Whether an item is where a document holds what it is: letters, marks and markers in the text, and the rest in a marker or among what is written again. */
const isPlaced =
  (yjs: Y.Doc) =>
  ({ parent, parentSub, content }: Y.Item): boolean => {
    const text = textOf(yjs);
    if (parent === text) return parentSub === null && !(content instanceof Y.ContentAny);
    return (isMarker(text, parent) || parent === againOf(yjs)) && parentSub !== null && content instanceof Y.ContentAny;
  };

/** Whether the document has some letters of a client, gone or not. */
const isHeld = (yjs: Y.Doc, [client, end]: [number, number]): boolean => end <= Y.getState(yjs.store, client);

/** Whether an entry says of letters of its own writer, which the document has, that they are other letters that it has. */
const isSound = (yjs: Y.Doc, [{ id }, { by, copy, length, client, clock }]: [Y.Item, Again]): boolean =>
  by === id.client && !(client === by && clock === copy) && isHeld(yjs, [by, copy + length]) && isHeld(yjs, [client, clock + length]);

/** Whether an item is an entry of what is written again that its writer may not write. */
const isUnsound =
  (yjs: Y.Doc) =>
  (item: Y.Item): boolean => {
    if (item.parent !== againOf(yjs)) return false;
    const again = againIn(item.parentSub, againOf(yjs).get(String(item.parentSub)));
    return again === null || !isSound(yjs, [item, again]);
  };

/** What an update did that no document can have, if anything. */
const faultIn = (yjs: Y.Doc, { brought, removed }: MergeEffect): string | undefined => {
  if (!isComplete(yjs)) return "The update builds on one that the document does not hold.";
  if (isOutOfPlace(yjs, brought)) return "The update is not one of a document: it puts letters or blocks where they say they were not.";
  const live = brought.filter(({ deleted }) => !deleted);
  if (!live.every(isPlaced(yjs))) return "The update is not one of a document: it puts something where a document has no place for it.";
  const isUnsaid = removed.some(({ parent }) => parent === againOf(yjs)) || live.some(isUnsound(yjs));
  return isUnsaid ? "The update is not one of a document: it says what it may not of letters written again." : undefined;
};

/** Reads the marks that an item sets, if it is a format that sets some. One that ends a mark sets none. */
const readMarks = ({ content, deleted }: Y.Item): void => {
  if (deleted || !(content instanceof Y.ContentFormat)) return;
  const set: unknown = content.value;
  if (set !== null) marksIn({ [content.key]: set });
};

/** Reads every mark and every marker that an update touched, as it leaves them: no other can be unreadable after it. Returns what cannot be read. */
const unreadIn = ({ brought, markers }: MergeEffect): string | undefined => {
  try {
    brought.forEach(readMarks);
    for (const marker of markers) blockOf({ marker, ops: [], start: 0 });
    return undefined;
  } catch (error) {
    if (error instanceof Unreadable || error instanceof RangeError) return `The update is not one of a document: ${error.message}`;
    throw error;
  }
};

export const malformed = (message: string): LiveVerdict<never> => ({ ok: false, refusal: { error: "InvalidParams", message } });

/** Merges an update. Returns what that leaves to mend, or why the document cannot have it, which is then spoiled. */
export const arrived = (yjs: Y.Doc, update: Uint8Array): LiveVerdict<Broken> =>
  yjs.transact((transaction) => {
    Y.applyUpdate(yjs, update);
    const touched = touchedBy(transaction);
    const fault = faultIn(yjs, touched) ?? unreadIn(touched);
    return fault === undefined ? { ok: true, value: brokenBy(yjs, touched) } : malformed(fault);
  });
