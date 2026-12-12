import { proseModel } from "@agentpages/prose";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { doneBy, type Kept, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

/** A document of one line, with a session of its own. */
const lineOf = (words: string): Kept => ({ ...writtenAs(words), session: words });

const typed = (document: Kept, letters: string): Uint8Array => doneBy(document, (text) => { text.insert(0, letters); });

/** A document with one update more, as another process leaves it. */
const laterOf = ({ session, parts }: Kept, update: Uint8Array): Kept => ({ session, parts: [...parts, update] });

/** How many documents Yjs holds while something is done. */
const heldIn = (act: () => void): number => {
  const get = vi.spyOn(Y.Doc.prototype, "get");
  act();
  const held = new Set(get.mock.contexts).size;
  get.mockRestore();
  return held;
};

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
