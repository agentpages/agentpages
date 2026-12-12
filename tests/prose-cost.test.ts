import { proseModel } from "@agentpages/prose";
import { Fragment } from "prosemirror-model";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { doneBy, editedIn, type Kept, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

const documentOf = (blocks: number): Kept => writtenAs(Array.from({ length: blocks }, (_, at) => `Paragraph ${String(at)} with **some** words.`).join("\n\n"));

/** How many times Yjs is asked for what the text holds while something is done. */
const readsIn = (act: () => void): number => {
  const read = vi.spyOn(Y.Text.prototype, "toDelta");
  act();
  const count = read.mock.calls.length;
  read.mockRestore();
  return count;
};

/** What a keystroke, an agent's edit of one block and a read cost in a document of so many blocks, once it was read. */
const costsIn = (blocks: number): number[] => {
  const document = documentOf(blocks);
  readText(document);
  const typing = (): void => {
    mergedInto(document, doneBy(document, (text) => { text.insert(text.length - 3, "x"); }));
  };
  typing();
  return [
    readsIn(typing),
    readsIn(() => { editedIn(document, { op: "replace", target: { find: "Paragraph 3 " }, content: { text: "Line 3 " } }); }),
    readsIn(() => { readText(document, "outline"); }),
  ];
};

test("[LIVE-3] a keystroke, an edit of one block and a read of a document cost as much in a document of 2,000 blocks as in one of 200", () => {
  expect(costsIn(2000)).toStrictEqual(costsIn(200));
});

test("[LIVE-2] the state of a document is the same from the log, however many calls came before", () => {
  const document = documentOf(3);
  const typed = doneBy(document, (text) => { text.insert(1, "x"); });
  proseModel.edit({ ...document, parts: [...document.parts] }, [{ op: "insert", at: { root: true }, side: "end", content: { text: "never saved" } }]);
  mergedInto(document, typed);

  expect(readText(document)).not.toContain("never saved");
  expect(proseModel.state(document)).toStrictEqual(proseModel.state({ session: document.session, parts: [...document.parts] }));
});

/** How many times one document is compared with another while something is done, as it is when Markdown is read back. */
const comparisonsIn = (act: () => void): number => {
  const compare = vi.spyOn(Fragment.prototype, "eq");
  act();
  const count = compare.mock.calls.length;
  compare.mockRestore();
  return count;
};

const LEADS = ["", "## ", "- ", "- [ ] ", "- [x] ", "1. ", "> "];

const SPANS = ["some plain words, 4 of them.", "some **bold 2** words", "some *italic* words", "some ~~gone~~ words", "some `a` words", "some [linked](http://a.io/b) words", "some **two** bold **words**"];

test.each(LEADS.flatMap((lead) => SPANS.map((words) => lead + words)))("[LIVE-3] %j is read without reading its Markdown back", (markdown) => {
  const document = writtenAs(markdown);

  expect(comparisonsIn(() => { expect(readText(document)).toContain(markdown); })).toBe(0);
});
