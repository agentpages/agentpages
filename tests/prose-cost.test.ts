import { printMarkdown, proseModel, TEXT } from "@agentpages/prose";
import { Fragment } from "prosemirror-model";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { docFrom, textOf } from "./support/prose.ts";
import { doneBy, editedIn, editing, idAt, kept, type Kept, keyOf, markerOf, mergedInto, readText, startedByTwo, writtenAs, writtenFirst } from "./support/prose-live.ts";
import { stepsOf } from "./support/steps.ts";
import { idBytes, structUpdate, varString } from "./support/forged.ts";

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

test("[PROSE-2] an agent reads a paragraph of 20,000 words, whichever of them are bold", () => {
  const words = "**bold** and not ".repeat(7000).trim();

  expect(readText(writtenAs(words))).toContain(words);
});

test("[LIVE-2] the state of a document is the same from the log, however many calls came before", () => {
  const document = documentOf(3);
  const typed = doneBy(document, (text) => { text.insert(1, "x"); });
  proseModel.edit({ ...document, parts: [...document.parts] }, editing([{ op: "insert", at: { root: true }, side: "end", content: { text: "never saved" } }]));
  mergedInto(document, typed);

  expect(readText(document)).not.toContain("never saved");
  expect(proseModel.state(document)).toStrictEqual(proseModel.state({ session: document.session, parts: [...document.parts] }));
});

/** What a person writes at once: so many blocks, one after another. */
const longUpdate = (blocks: number): Uint8Array =>
  doneBy(kept(), (text) => {
    for (let at = 0; at < blocks; at += 1) {
      text.insert(text.length, "Some words of a paragraph.");
      text.insertEmbed(text.length, markerOf({ type: "textblock", id: `b${String(at)}` }));
    }
  });

/** The steps of merging so many blocks at once, and of a letter that comes after another one. */
const stepsIn = (blocks: number): { whole: number; letter: number } => {
  const document = kept();
  const update = longUpdate(blocks);
  const whole = stepsOf(() => { mergedInto(document, update); });
  const typed = (): Uint8Array => doneBy(document, (text) => { text.insert(5, "x"); });
  mergedInto(document, typed());
  const letter = typed();
  return { whole, letter: stepsOf(() => { mergedInto(document, letter); }) };
};

test("[LIVE-3] a letter takes no more steps in a long document, and each block of one that comes at once no more than in a short one", () => {
  const [short, long] = [stepsIn(200), stepsIn(2000)];

  expect(long.letter / short.letter).toBeLessThan(1.2);
  expect(long.whole / short.whole).toBeLessThan(11);
});

const linesOf = (count: number, of: (at: number) => string): string => Array.from({ length: count }, (_, at) => of(at)).join("\n");

/** The steps of reading and writing a document of so many blocks. */
const stepsThrough = (markdown: string): number => {
  const doc = docFrom(markdown);
  return stepsOf(() => {
    printMarkdown(doc.children);
    textOf(doc, { kind: "document" });
  });
};

test.each<[string, (count: number) => string]>([
  ["a numbered list", (count) => linesOf(count, (at) => `${String(at + 1)}. Item **${String(at)}** of many`)],
  ["paragraphs", (count) => linesOf(count, (at) => `Line ${String(at)} with *some* <u>styled</u> words\n`)],
  ["a table", (count) => `| a | b |\n|---|---|\n${linesOf(count, (at) => `| ${String(at)} | x |`)}`],
])("[PROSE-2] [PROSE-16] twice as many blocks in %s take twice the steps to read and write", (_what, markdownOf) => {
  expect(stepsThrough(markdownOf(1000)) / stepsThrough(markdownOf(500))).toBeLessThan(2.2);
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

/** Letters of one person that each are an item of their own, in place of others, and as many entries that each name as many of both. */
const manySayings = (document: Kept, count: number): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const was = idAt(text, 0);
    for (let at = 0; at < 2 * count; at += 1) text.insert(0, "x");
    const { client, clock } = idAt(text, 2 * count - 1);
    text.delete(2 * count, count);
    for (let at = 0; at < count; at += 1) yjs.getMap("again").set(keyOf(Y.createID(client, clock + at)), `${String(count)}.${keyOf(Y.createID(was.client, was.clock + at))}`);
  });

/** How many times something is looked up by its key while an update merges that says so much of the same letters. */
const lookupsIn = (count: number): number => {
  const document = writtenAs("x".repeat(2 * count));
  const update = manySayings(document, count);
  const look = vi.spyOn(Map.prototype, "get");
  mergedInto(document, update);
  const lookups = look.mock.calls.length;
  look.mockRestore();
  return lookups;
};

test("[PROSE-26] twice as many entries that name the same letters take at most twice as many lookups", () => {
  expect(lookupsIn(400)).toBeLessThanOrEqual(2 * lookupsIn(200));
});

/** A letter of client 3 between two others. */
const between = (clock: number, [origin, right]: [Y.ID, Y.ID]): Uint8Array =>
  structUpdate({ client: 3, clock, struct: [0xc4, ...idBytes(origin), ...idBytes(right), ...varString("x")] });

/** A letter of client 3 before another one, with none before it. */
const before = (clock: number, right: Y.ID): Uint8Array => structUpdate({ client: 3, clock, struct: [0x44, ...idBytes(right), ...varString("x")] });

const [LETTER, OTHER, LAST] = [Y.createID(1, 0), Y.createID(2, 0), Y.createID(3, 0)];

/** The last letter of client 3, as many each put before the last one, and as many more that all say they are between the letter of client 1 and that last letter. */
const farNeighbours = (count: number, put: (clock: number, right: Y.ID) => Uint8Array): Uint8Array =>
  Y.mergeUpdates([
    writtenFirst(3, (text) => { text.insert(0, "r"); }),
    ...Array.from({ length: count }, (_, at) => put(1 + at, Y.createID(3, at))),
    ...Array.from({ length: count }, (_, at) => between(1 + count + at, [LETTER, LAST])),
  ]);

/** The steps of merging an update into a document with the letters of clients 1 and 2. */
const stepsTo = (update: Uint8Array): number => {
  const document = startedByTwo();
  return stepsOf(() => { mergedInto(document, update); });
};

test.each<[string, (clock: number, right: Y.ID) => Uint8Array]>([
  ["a far letter of theirs", (clock, right) => between(clock, [OTHER, right])],
  ["no letter before them", before],
])("[LIVE-3] twice as many letters of one person that name %s take twice the steps", (_what, put) => {
  const [some = 0, twice = 0] = [300, 600].map((count) => stepsTo(farNeighbours(count, put)));

  expect(twice / some).toBeGreaterThan(1.8);
  expect(twice / some).toBeLessThan(2.2);
});
