import type { LiveVerdict } from "@agentpages/protocol";
import * as Y from "yjs";
import { type Again, againOf, saidBy } from "../model/again.js";
import { spanIn, spansOf } from "../model/spans.js";
import { type Broken, brokenBy } from "./broken.js";
import { isComplete, lookOf, textOf } from "./fold.js";
import { tooLargeIn } from "./large.js";
import { isOutOfPlace } from "./order.js";
import { type MergeEffect, touchedBy } from "./touched.js";
import { type StrayIn, unreadIn } from "./unread.js";

const isMarker = (text: Y.Text, type: unknown): boolean => type instanceof Y.Map && type.parent === text;

/** Whether an item is where a document holds what it is: letters, atoms, marks and markers in the text, and the rest in a marker, in the look, among the spans or among what is written again. */
const isPlaced =
  (yjs: Y.Doc) =>
  ({ parent, parentSub, content }: Y.Item): boolean => {
    const text = textOf(yjs);
    if (parent === text) return parentSub === null && !(content instanceof Y.ContentAny);
    return (isMarker(text, parent) || [againOf(yjs), spansOf(yjs), lookOf(yjs)].some((root) => root === parent)) && parentSub !== null && content instanceof Y.ContentAny;
  };

/** Whether the document has some letters of a client, gone or not. */
const isHeld = (yjs: Y.Doc, [client, end]: [number, number]): boolean => end <= Y.getState(yjs.store, client);

/** Whether an entry says of letters of its own writer, which the document has, that they are other letters that it has. */
const isSound = (yjs: Y.Doc, [{ id }, { by, copy, length, client, clock }]: [Y.Item, Again]): boolean =>
  by === id.client && !(client === by && clock < copy + length && copy < clock + length) && isHeld(yjs, [by, copy + length]) && isHeld(yjs, [client, clock + length]);

/** Whether an item is an entry of what is written again that its writer may not write. */
const isUnsound =
  (yjs: Y.Doc) =>
  (item: Y.Item): boolean =>
    saidBy(yjs, item).some((again) => again === null || !isSound(yjs, [item, again]));

/** Whether an item is a span of letters that the document has never had. Spans are read first. */
const isOfNone =
  (yjs: Y.Doc) =>
  ({ parent, parentSub }: Y.Item): boolean =>
    parent === spansOf(yjs) && !spanIn(spansOf(yjs).get(String(parentSub))).runs.every(({ client, to }) => isHeld(yjs, [client, to]));

/** What an update did that no document can have, if anything. */
const faultIn = (yjs: Y.Doc, { brought, removed }: MergeEffect): string | undefined => {
  if (!isComplete(yjs)) return "The update builds on one that the document does not hold.";
  if (isOutOfPlace(yjs, brought)) return "The update is not one of a document: it puts letters or blocks where they say they were not.";
  const live = brought.filter(({ deleted }) => !deleted);
  if (!live.every(isPlaced(yjs))) return "The update is not one of a document: it puts something where a document has no place for it.";
  const isUnsaid = removed.some(({ parent }) => parent === againOf(yjs)) || live.some(isUnsound(yjs));
  return isUnsaid ? "The update is not one of a document: it says what it may not of letters written again." : undefined;
};

/** Whether an update marks letters that the document does not have. */
const unheldIn = (yjs: Y.Doc, { brought }: MergeEffect): string | undefined =>
  brought.some((item) => !item.deleted && isOfNone(yjs)(item)) ? "The update is not one of a document: it marks letters that the document does not have." : undefined;

export const malformed = (message: string): LiveVerdict<never> => ({ ok: false, refusal: { error: "InvalidParams", message } });

/** Merges an update. Returns what that leaves to mend, or why the document cannot have it, which is then spoiled. */
export const arrived = (yjs: Y.Doc, { update, strayIn }: { update: Uint8Array; strayIn: StrayIn }): LiveVerdict<Broken> =>
  yjs.transact((transaction) => {
    Y.applyUpdate(yjs, update);
    const touched = touchedBy(transaction);
    const fault = faultIn(yjs, touched) ?? unreadIn(yjs, { ...touched, strayIn }) ?? unheldIn(yjs, touched) ?? (touched.markers.size > 0 ? tooLargeIn(textOf(yjs)) : undefined);
    return fault === undefined ? { ok: true, value: brokenBy(yjs, touched) } : malformed(fault);
  });
