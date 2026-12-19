import type { Mark, Node } from "prosemirror-model";
import * as Y from "yjs";
import { saidBy } from "../model/again.js";
import { marksIn, nodeOf, readAtom } from "../model/flat.js";
import { checkEntries } from "../model/roots.js";
import { spanIn, spansOf } from "../model/spans.js";
import { readOr, unreadable, Unreadable, valid } from "../model/unreadable.js";
import { checkLook } from "./fold.js";
import type { MergeEffect } from "./touched.js";

/** What a model has no use for of a mark, of an atom, of a block, a row or a cell without what is in it, or of the look of a document, if anything. */
export type StrayIn = (read: Mark | Node) => string | undefined;

/** Reads no further when a model has no use for something. */
const expected = (strayIn: StrayIn, read: Mark | Node): void => {
  const stray = strayIn(read);
  if (stray !== undefined) throw unreadable(stray);
};

/** Reads the marks that a format sets. One that ends a mark sets none. */
const readMarks = ({ key, value }: Y.ContentFormat, strayIn: StrayIn): void => {
  const set: unknown = value;
  if (set !== null) for (const mark of marksIn({ [key]: set })) expected(strayIn, mark);
};

/** Reads an atom, or the marks that an item sets. */
const readWords = ({ content }: Y.Item, strayIn: StrayIn): void => {
  if (content instanceof Y.ContentEmbed) expected(strayIn, readAtom(content.embed));
  if (content instanceof Y.ContentFormat) readMarks(content, strayIn);
};

/** What an update touched, and what says of it that a document has no such thing. */
export interface ReadEffect extends MergeEffect {
  strayIn: StrayIn;
}

/** Reads all that an update touched, as it leaves it: nothing else can be unreadable after it. */
const readTouched = (yjs: Y.Doc, { brought, markers, strayIn }: ReadEffect): void => {
  const live = brought.filter(({ deleted }) => !deleted);
  for (const item of live) readWords(item, strayIn);
  for (const marker of markers) expected(strayIn, nodeOf({ marker, ops: [], spans: [], start: 0 }));
  for (const { parent, parentSub } of live) if (parent === spansOf(yjs)) spanIn(spansOf(yjs).get(String(parentSub)));
  expected(strayIn, checkLook(yjs));
  checkEntries(yjs, live.flatMap((item) => saidBy(yjs, item).flat()));
};

/** What a read of an update gives, or why it cannot be read. */
const readOf = <T>(read: () => T): { value: T } | { fault: string } => {
  const value = readOr(() => valid(read));
  return value instanceof Unreadable ? { fault: `The update is not one of a document: ${value.message}` } : { value };
};

/** What an update touched that cannot be read, if anything. */
export const unreadIn = (yjs: Y.Doc, touched: ReadEffect): string | undefined => {
  const read = readOf(() => { readTouched(yjs, touched); });
  return "fault" in read ? read.fault : undefined;
};
