import { proseModel } from "@agentpages/prose";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { doneBy, heldIn, type Kept, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

/** A document of one line, with a session of its own. */
const lineOf = (words: string): Kept => ({ ...writtenAs(words), session: words });

const typed = (document: Kept, letters: string): Uint8Array => doneBy(document, (text) => { text.insert(0, letters); });

/** A document with one update more, as another process leaves it. */
const laterOf = ({ session, parts }: Kept, update: Uint8Array): Kept => ({ session, parts: [...parts, update] });

const readAll = (documents: readonly Kept[]): void => {
  documents.forEach((document) => { readText(document); });
};

test("[LIVE-3] a document that stays in use is folded once, whatever is done to it and whoever saves it", () => {
  const document = lineOf("in use");
  const [own, elsewhere] = [typed(document, "a"), typed(document, "b")];

  expect(
    heldIn(() => {
      readText(document);
      mergedInto(document, own);
      mergedInto(document, own);
      readText(document);
      readText(laterOf(document, elsewhere));
    }),
  ).toBe(1);
});

test("[LIVE-3] a document of several parts that is read anew is folded once, and so is one that grew by several", () => {
  const document = laterOf(lineOf("parts"), typed(lineOf("parts"), "a"));
  const later = laterOf(laterOf(document, typed(document, "b")), typed(document, "c"));

  expect(heldIn(() => { readAll([document, document, later, later]); })).toBe(1);
});

test("[LIVE-3] a document reads as its parts say, when another process saved more of them", () => {
  const document = lineOf("later");
  const later = laterOf(laterOf(document, typed(document, "a")), typed(document, "b"));
  readText(document);

  expect(readText(later)).toMatch(/(ab|ba)later/u);
  expect(readText(laterOf(later, typed(later, "c")))).toMatch(/c(ab|ba)later/u);
});

test("[LIVE-3] a change that was never saved is not in the document", () => {
  const document = lineOf("saved");
  const [lost, saved] = [typed(document, "lost "), typed(document, "well ")];
  proseModel.merge(document, lost);

  expect(readText(laterOf(document, saved))).toContain("well saved");
  expect(readText(laterOf(document, saved))).not.toContain("lost");
});

test("[LIVE-11] an earlier revision reads as it was, after a later one was read", () => {
  const document = lineOf("earlier");
  readText(laterOf(document, typed(document, "not ")));

  expect(readText(document)).not.toContain("not");
});

test("[LIVE-3] the eight documents used last stay folded, and no more", () => {
  const documents = Array.from({ length: 9 }, (_, at) => lineOf(`document ${String(at)}`));

  expect(heldIn(() => { readAll(documents); readAll(documents.slice(1)); })).toBe(9);
  expect(heldIn(() => { readAll(documents); readAll(documents.slice(0, 1)); })).toBe(10);
});

test("[LIVE-3] a document that has many parts when it is first read is folded once", () => {
  const document = lineOf("many");
  const many = ["a", "b", "c"].map((letter) => typed(document, letter)).reduce(laterOf, document);

  expect(heldIn(() => { readAll([many, many]); })).toBe(1);
});

test("[LIVE-3] a merge brings the same to a document that is folded anew as to one that stayed folded", () => {
  const document = lineOf("a **bc** d");
  const without = (at: number): Uint8Array => doneBy(document, (text) => { text.delete(at, 1); });
  const [first, second] = [without(3), without(4)];
  mergedInto(document, first);
  const anew = { ...document, session: "anew" };
  const brought = [document, anew].map((one) => proseModel.merge(one, second));

  expect(brought[0]).toStrictEqual(brought[1]);
});

test("[LIVE-3] a document that stays folded is no longer listened to once a change of it was made", () => {
  const document = lineOf("heard");
  const [on, off] = [vi.spyOn(Y.Doc.prototype, "on"), vi.spyOn(Y.Doc.prototype, "off")];
  proseModel.merge(document, typed(document, "a"));
  const [begun, ended] = [on.mock.calls, off.mock.calls];
  vi.restoreAllMocks();

  expect(ended.filter(([name]) => name === "update")).toStrictEqual(begun.filter(([name]) => name === "update"));
  expect(ended).not.toHaveLength(0);
});
