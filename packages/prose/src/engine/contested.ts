import * as Y from "yjs";
import { idsOf, keyOf, lettersIn, yjsOf } from "../model/again.js";
import { cutOut } from "../model/cover.js";
import { byKey, idsIn, isWithin } from "../model/ranges.js";
import { sayRedone } from "../model/redone.js";
import { rootsOf } from "../model/roots.js";
import { isSameCover, type Span, spanIn, spansOf } from "../model/spans.js";
import { allWritten, AT_ONCE } from "../model/writing.js";
import type { MergeEffect } from "./touched.js";

const OVERRULED = "Someone else had decided the other way on a suggestion first, and that decision stands.";

/** A decision that an update brings, and the letters of which the opposite was decided before. */
interface Opposed {
  now: Span;
  ids: readonly Y.ID[];
}

/** What a merge has to settle of decisions that people made at once. */
export interface Contest {
  opposed: readonly Opposed[];
  /** The letters and markers, with their attributes, that the later decision takes away though the earlier one left them. */
  back: readonly Y.ID[];
}

/** Tells which letters of a text stand, whichever copy of them. */
export const standingIn = (text: Y.Text): ((id: Y.ID) => boolean) => {
  const rootOf = rootsOf(yjsOf(text));
  const standing = new Set(lettersIn(text).map(({ id }) => keyOf(rootOf(id))));
  return (id) => standing.has(keyOf(id));
};

/** The decisions that some items wrote against one from before. Words that a decision took away and that are back are as if it was never made. */
const opposedIn = (text: Y.Text, brought: readonly Y.Item[]): Opposed[] => {
  const spans = spansOf(yjsOf(text));
  const fresh = new Set(brought.filter(({ parent }) => parent === spans).map(({ parentSub }) => String(parentSub)));
  const decisions = [...fresh].map((key) => spanIn(spans.get(key))).filter(({ over }) => over !== null);
  if (decisions.length === 0) return [];
  const [earlier, isStanding] = [[...spans.entries()].filter(([key]) => !fresh.has(key)).map(([, value]) => spanIn(value)), standingIn(text)];
  return decisions.flatMap((now) => {
    const isDecided = isWithin(earlier.filter((before) => before.over !== null && before.over !== now.over && isSameCover(before, now)).flatMap(({ runs }) => runs));
    const ids = now.runs.flatMap(idsIn).filter((id) => isDecided(id) && (now.over === "gone" || !isStanding(id)));
    return ids.length === 0 ? [] : [{ now, ids }];
  });
};

/** Finds what an update decides though the opposite was decided first. Yjs keeps what the letters hold that it took away. */
export const contestIn = (text: Y.Text, { brought, removed }: Pick<MergeEffect, "brought" | "removed">): Contest => {
  const opposed = opposedIn(text, brought.filter(({ deleted }) => !deleted));
  if (opposed.length === 0) return { opposed, back: [] };
  const [rootOf, taken] = [rootsOf(yjsOf(text)), new Set(opposed.filter(({ now }) => now.over === "gone").flatMap(({ ids }) => ids.map(keyOf)))];
  const isBack = (id: Y.ID): boolean => taken.has(keyOf(rootOf(id)));
  const items = removed.filter((item) => item.parentSub === null && idsOf(item).some(isBack));
  const markers = new Set<unknown>(items.map(({ content }) => content instanceof Y.ContentType && content.type));
  const attributes = removed.filter(({ parent }) => markers.has(parent));
  for (const item of [...items, ...attributes]) item.keep = true;
  return { opposed, back: [...items.flatMap(idsOf).filter(isBack), ...attributes.flatMap(idsOf)] };
};

/** Some letters and markers as Yjs has what a change deleted. */
const deletesOf = (ids: readonly Y.ID[]): Y.Transaction["deleteSet"] => {
  const [encoder, clients] = [new Y.UpdateEncoderV1(), byKey(ids, ({ client }) => client)];
  encoder.writeLen(0);
  encoder.writeLen(clients.size);
  for (const [client, own] of clients) {
    encoder.writeClient(client);
    encoder.writeLen(own.length);
    for (const { clock } of own.toSorted((one, other) => one.clock - other.clock)) {
      encoder.writeDsClock(clock);
      encoder.writeDsLen(1);
    }
  }
  return Y.decodeUpdate(encoder.toUint8Array()).ds;
};

/** A change as Yjs's undo keeps it, which only Yjs can make. */
const someChange = (): Y.UndoManager["undoStack"] => {
  const text = new Y.Doc().getText();
  const manager = new Y.UndoManager(text);
  text.insert(0, " ");
  return manager.undoStack;
};

/** Brings back what the first of two opposite decisions left, as an undo would, and says so to who made the second. */
export const contestSettled = (text: Y.Text, contest: Contest): string[] => {
  if (contest.opposed.length === 0) return [];
  for (const { now, ids } of contest.opposed) allWritten(yjsOf(text), [cutOut(yjsOf(text), { span: now, ids, over: now.over }), AT_ONCE]);
  const manager = new Y.UndoManager(text, { trackedOrigins: new Set() });
  const undone = { deletions: deletesOf(contest.back), insertions: Y.createDeleteSet() };
  for (const change of someChange()) manager.undoStack.push(Object.assign(change, undone));
  manager.undo();
  manager.destroy();
  sayRedone(text, { undone, rest: [], most: Infinity });
  return [OVERRULED];
};
