import * as Y from "yjs";
import { saidBy } from "../model/again.js";
import { blockOf, checkAtom, marksIn } from "../model/flat.js";
import { checkEntries } from "../model/roots.js";
import { spanIn, spansOf } from "../model/spans.js";
import { Unreadable } from "../model/unreadable.js";
import { checkLook, lookOf } from "./fold.js";
import type { MergeEffect } from "./touched.js";

/** Reads the marks that a format sets. One that ends a mark sets none. */
const readMarks = ({ key, value }: Y.ContentFormat): void => {
  const set: unknown = value;
  if (set !== null) marksIn({ [key]: set });
};

/** Reads an atom, or the marks that an item sets. */
const readWords = ({ content }: Y.Item): void => {
  if (content instanceof Y.ContentEmbed) checkAtom(content.embed);
  if (content instanceof Y.ContentFormat) readMarks(content);
};

/** Reads all that an update touched, as it leaves it: nothing else can be unreadable after it. */
const readTouched = (yjs: Y.Doc, { brought, markers }: MergeEffect): void => {
  const live = brought.filter(({ deleted }) => !deleted);
  live.forEach(readWords);
  for (const marker of markers) blockOf({ marker, ops: [], start: 0 });
  for (const { parent, parentSub } of live) if (parent === spansOf(yjs)) spanIn(spansOf(yjs).get(String(parentSub)));
  if (live.some(({ parent }) => parent === lookOf(yjs))) checkLook(yjs);
  checkEntries(yjs, live.flatMap((item) => saidBy(yjs, item).flatMap((again) => again ?? [])));
};

/** What an update touched that cannot be read, if anything. */
export const unreadIn = (yjs: Y.Doc, touched: MergeEffect): string | undefined => {
  try {
    readTouched(yjs, touched);
    return undefined;
  } catch (error) {
    if (error instanceof Unreadable || error instanceof RangeError) return `The update is not one of a document: ${error.message}`;
    throw error;
  }
};
