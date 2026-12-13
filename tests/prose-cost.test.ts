import { proseModel, TEXT } from "@agentpages/prose";
import { Fragment } from "prosemirror-model";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { idBytes, structUpdate, varString } from "./support/forged.ts";
import { doneBy, editedIn, idAt, kept, type Kept, keyOf, markerOf, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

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

const FIRST = "Paragraph 0 with some words.";

/** Writes the first letter of the text again, and says so. */
const writeAgain = (text: Y.Text, yjs: Y.Doc): void => {
  const was = idAt(text, 0);
  text.insert(0, FIRST.charAt(0));
  yjs.getMap("again").set(keyOf(idAt(text, 0)), `1.${keyOf(was)}`);
};

/** Letters after the last block, and that they are gone again, from an editor whose Yjs keeps what was deleted. */
const goneAtTheEnd = (document: Kept): Uint8Array => {
  const yjs = new Y.Doc({ gc: false });
  Y.applyUpdate(yjs, proseModel.state(document));
  const [text, before] = [yjs.getText(TEXT), Y.encodeStateVector(yjs)];
  text.insert(text.length, "gone");
  text.delete(text.length - 4, 4);
  return Y.encodeStateAsUpdate(yjs, before);
};

test.each<[string, (document: Kept) => Uint8Array]>([
  ["typed into a block", (document) => doneBy(document, (text) => { text.insert(1, "x"); })],
  ["typed at the end of a block", (document) => doneBy(document, (text) => { text.insert(FIRST.length, "x"); })],
  ["written again", (document) => doneBy(document, writeAgain)],
  ["typed after the last block and gone again", goneAtTheEnd],
])("[PROSE-13] letters %s leave no block to mend, so the text is not read for them", (_what, updateOf) => {
  const document = documentOf(3);
  readText(document);
  const update = updateOf(document);

  expect(readsIn(() => { mergedInto(document, update); })).toBe(0);
  expect(readText(document)).toContain("Paragraph 2 with");
});

/** How many times something of a Yjs document is looked at, to see whether it is there, while a keystroke merges. */
const looksIn = (blocks: number): number => {
  const document = documentOf(blocks);
  readText(document);
  const typed = doneBy(document, (text) => { text.insert(1, "x"); });
  const look = vi.spyOn(Y.Item.prototype, "deleted", "get");
  mergedInto(document, typed);
  const count = look.mock.calls.length;
  look.mockRestore();
  return count;
};

test("[LIVE-3] a keystroke looks at no more of a document of 500 blocks than of one of 50", () => {
  expect(looksIn(500)).toBe(looksIn(50));
});

test("[LIVE-2] the state of a document is the same from the log, however many calls came before", () => {
  const document = documentOf(3);
  const typed = doneBy(document, (text) => { text.insert(1, "x"); });
  proseModel.edit({ ...document, parts: [...document.parts] }, [{ op: "insert", at: { root: true }, side: "end", content: { text: "never saved" } }]);
  mergedInto(document, typed);

  expect(readText(document)).not.toContain("never saved");
  expect(proseModel.state(document)).toStrictEqual(proseModel.state({ session: document.session, parts: [...document.parts] }));
});

/** How many milliseconds each update takes to merge. */
const timesOf = (document: Kept, updates: readonly Uint8Array[]): number[] =>
  updates.map((update) => {
    const start = performance.now();
    mergedInto(document, update);
    return performance.now() - start;
  });

/** What a person writes at once: so many blocks, one after another. */
const longUpdate = (blocks: number): Uint8Array =>
  doneBy(kept(), (text) => {
    for (let at = 0; at < blocks; at += 1) {
      text.insert(text.length, "Some words of a paragraph.");
      text.insertEmbed(text.length, markerOf({ type: "textblock", id: `b${String(at)}` }));
    }
  });

test("[LIVE-3] a letter costs no more in a long document, and a long document merges at once", () => {
  const document = kept();
  const [whole] = timesOf(document, [longUpdate(20_000)]);
  const letters = Array.from({ length: 11 }, (_, at) => doneBy(document, (text) => { text.insert(5 + at, "x"); }));
  const middle = timesOf(document, letters).toSorted((one, other) => one - other)[5];

  expect(whole).toBeLessThan(3000);
  expect(middle).toBeLessThan(1.5);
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

/** Letters of one person that each are an item of their own, and as many entries that all say they are the same other letters. */
const manySayings = (document: Kept, count: number): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const was = idAt(text, 0);
    for (let at = 0; at < 2 * count; at += 1) text.insert(0, "y");
    const { client, clock } = idAt(text, 2 * count - 1);
    for (let at = 0; at < count; at += 1) yjs.getMap("again").set(keyOf(Y.createID(client, clock + at)), `${String(count)}.${keyOf(was)}`);
  });

test("[PROSE-26] thousands of entries that name the same letters are read at once", () => {
  const document = writtenAs("x".repeat(6000));
  const [time] = timesOf(document, [manySayings(document, 6000)]);

  expect(time).toBeLessThan(1000);
});

/** What a person whose Yjs client has this number writes in a new document. */
const writtenFirst = (client: number, write: (text: Y.Text) => void): Uint8Array => {
  const yjs = new Y.Doc();
  yjs.clientID = client;
  write(yjs.getText(TEXT));
  return Y.encodeStateAsUpdate(yjs);
};

/** A letter of client 3 between two others, the one before and the one after. */
const between = (clock: number, [origin, right]: [Y.ID, Y.ID]): Uint8Array =>
  structUpdate({ client: 3, clock, struct: [0xc0 | 4, ...idBytes(origin), ...idBytes(right), ...varString("x")] });

/** The last letter of client 3, as many each put before the last one, and as many more that all say they are between the letter of client 1 and that last letter. */
const farNeighbours = (count: number): Uint8Array => {
  const [first, second, last] = [Y.createID(1, 0), Y.createID(2, 0), Y.createID(3, 0)];
  return Y.mergeUpdates([
    writtenFirst(3, (text) => { text.insert(0, "r"); }),
    ...Array.from({ length: count }, (_, at) => between(1 + at, [second, Y.createID(3, at)])),
    ...Array.from({ length: count }, (_, at) => between(1 + count + at, [first, last])),
  ]);
};

test("[LIVE-3] thousands of letters that name a neighbour far away among letters of the same person merge at once", () => {
  const document = kept();
  const block = writtenFirst(2, (text) => {
    text.insert(0, "z");
    text.insertEmbed(1, markerOf({ type: "textblock", id: "a" }));
  });
  mergedInto(document, Y.mergeUpdates([writtenFirst(1, (text) => { text.insert(0, "l"); }), block]));
  const [time] = timesOf(document, [farNeighbours(6000)]);

  expect(time).toBeLessThan(400);
});
