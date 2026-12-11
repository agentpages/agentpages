import { proseModel } from "@agentpages/prose";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { doneBy, editedIn, type Kept, mergedInto, readText, wordsIn, writtenAs } from "./support/prose-live.ts";

const documentOf = (blocks: number): Kept => writtenAs(Array.from({ length: blocks }, (_, at) => `Paragraph ${String(at)} with **some** words.`).join("\n\n"));

/** How many times Yjs is asked for what a block holds while something is done. */
const readsIn = (act: () => void): number => {
  const reads = [vi.spyOn(Y.XmlElement.prototype, "getAttribute"), vi.spyOn(Y.XmlElement.prototype, "getAttributes"), vi.spyOn(Y.XmlText.prototype, "toDelta"), vi.spyOn(Y.XmlFragment.prototype, "toArray")];
  act();
  const count = reads.reduce((sum, read) => sum + read.mock.calls.length, 0);
  for (const read of reads) read.mockRestore();
  return count;
};

/** What a keystroke, an agent's edit of one block and a read cost in a document of so many blocks, once it was read. */
const costsIn = (blocks: number): number[] => {
  const document = documentOf(blocks);
  readText(document);
  const typing = (): void => {
    mergedInto(document, doneBy(document, (fragment) => { wordsIn(fragment, 1).insert(0, "x"); }));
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
  const typed = doneBy(document, (fragment) => { wordsIn(fragment, 0).insert(0, "x"); });
  proseModel.edit({ ...document, parts: [...document.parts] }, [{ op: "insert", at: { root: true }, side: "end", content: { text: "never saved" } }]);
  mergedInto(document, typed);

  expect(readText(document)).not.toContain("never saved");
  expect(proseModel.state(document)).toStrictEqual(proseModel.state({ session: document.session, parts: [...document.parts] }));
});
