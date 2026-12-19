import { blocksIn, proseModel, schema, stepsWritten, TEXT } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, doneBy, editedIn, idAt, idsOf, type Kept, keyOf, kept, markerOf, mergedInto, writtenAs } from "./support/prose-live.ts";

const textIn = (document: Kept): Y.Text => docFrom(proseModel.state(document)).getText(TEXT);

/** What a document says of letters written again, in order. */
const saidOf = (yjs: Y.Doc): [string, unknown][] => [...yjs.getMap("again").entries()].toSorted(([one], [other]) => (one < other ? -1 : 1));

const saidIn = (document: Kept): [string, unknown][] => saidOf(docFrom(proseModel.state(document)));

/** Moves the first block of a document behind the last, as an agent does. */
const firstMoved = (document: Kept): Kept => {
  const ids = idsOf(document);
  editedIn(document, { op: "move", target: { blocks: ids.slice(0, 1) }, at: { blocks: ids.slice(-1) }, side: "after" });
  return document;
};

/** What letters that were written in place of others are said to be: each run by its first letter, its length and the letter it replaced. */
const runs = (...said: [now: Y.ID, length: number, was: Y.ID][]): [string, unknown][] =>
  said.map(([now, length, was]): [string, unknown] => [keyOf(now), `${String(length)}.${keyOf(was)}`]).toSorted(([one], [other]) => (one < other ? -1 : 1));

/** What is said of the letters of `one` and of its marker, once they stand behind a block of three letters. */
const oneMoved = (was: Y.Text, text: Y.Text): [string, unknown][] => runs([idAt(text, 4), 3, idAt(was, 0)], [idAt(text, 7), 1, idAt(was, 3)]);

test.each(["one", "**one**"])("[PROSE-19] [PROSE-26] a move of %s says of its letters and of its marker what they are, once each", (words) => {
  const document = writtenAs(`${words}\n\ntwo`);
  const was = textIn(document);
  const text = textIn(firstMoved(document));

  expect(saidIn(document)).toStrictEqual(oneMoved(was, text));
});

/** A document whose first block is `ab`, each letter by another person: the first and the second letter they wrote. */
const byTwo = (): Kept => {
  const document = kept();
  mergedInto(document, doneBy(document, (text, yjs) => {
    yjs.clientID = 1;
    text.insert(0, "a");
    text.insertEmbed(1, markerOf({ type: "textblock", id: "first" }));
    text.insertEmbed(2, markerOf({ type: "divider", id: "last1" }));
  }));
  mergedInto(document, doneBy(document, (text, yjs) => {
    yjs.clientID = 2;
    text.insert(0, "x");
    text.insert(2, "b");
    text.delete(0, 1);
  }));
  return document;
};

test("[PROSE-26] a move says apart of letters that two people wrote which they are, also where their clocks go on", () => {
  const document = byTwo();
  const was = textIn(document);
  const text = textIn(firstMoved(document));

  expect([idAt(was, 0), idAt(was, 1)]).toMatchObject([{ client: 1, clock: 0 }, { client: 2, clock: 1 }]);
  expect(saidIn(document)).toStrictEqual(runs([idAt(text, 1), 1, idAt(was, 0)], [idAt(text, 2), 1, idAt(was, 1)], [idAt(text, 3), 1, idAt(was, 2)]));
});

test("[PROSE-13] letters whose marker goes, for it is written in place of by another, get a block of their own", () => {
  const document = writtenAs("one");
  mergedInto(document, doneBy(document, (text) => {
    text.insertEmbed(0, markerOf({ type: "textblock", id: "early" }));
    text.insert(0, "x");
  }));
  const text = textIn(document);
  const [copy, marker] = [idAt(text, 1), idAt(text, 5)];
  const change = mergedInto(document, doneBy(document, (_text, yjs) => {
    yjs.clientID = copy.client;
    yjs.getMap("again").set(keyOf(copy), `1.${keyOf(marker)}`);
  }));

  expect(blocksOf(document)).toStrictEqual(["x", "one"]);
  expect(change?.notices).toHaveLength(1);
});

/** How many letters are read when a person writes the first one again, in a document of so many blocks. */
const readFor = (blocks: number): number => {
  const document = writtenAs(Array.from({ length: blocks }, () => "words").join("\n\n"));
  const update = doneBy(document, (text, yjs) => {
    const was = idAt(text, 0);
    text.insert(0, "w");
    yjs.getMap("again").set(keyOf(idAt(text, 0)), `1.${keyOf(was)}`);
  });
  const read = vi.spyOn(String.prototype, "charAt");
  mergedInto(document, update);
  const count = read.mock.calls.length;
  read.mockRestore();
  return count;
};

test("[LIVE-3] a letter that is written again has no more of a document of 500 blocks read than of one of 50", () => {
  expect(readFor(500)).toBe(readFor(50));
});

test("[PROSE-15] words that stay between others that an agent changes are written no marks", () => {
  const document = writtenAs("one **two** three four");
  const format = vi.spyOn(Y.Text.prototype, "format");
  editedIn(document, { op: "replace", target: { find: "one two three four" }, content: { markdown: "1 **two** 3 four" } });

  expect(blocksOf(document)).toStrictEqual(["1 two 3 four"]);
  expect(format).not.toHaveBeenCalled();
});

test("[PROSE-19] letters that a person deletes within a word go from its other copy too, and no others do", () => {
  const yjs = docFrom(proseModel.state(writtenAs("abcdef")));
  const text = yjs.getText(TEXT);
  const was = idAt(text, 0);
  text.insert(7, "abcdef");
  yjs.getMap("again").set(keyOf(idAt(text, 7)), `6.${keyOf(was)}`);
  text.insertEmbed(13, markerOf({ type: "textblock", id: "copy1" }));
  const edit = new Transform(schema.node("doc", null, blocksIn(text))).delete(11, 13);
  stepsWritten(text, [[edit], { most: 100_000 }]);

  expect(blocksIn(text).map(({ textContent }) => textContent)).toStrictEqual(["abef", "abef"]);
});

/** Moves the first block of a document behind the last as an editor does whose Store takes few bytes, so that each of some changes says what it writes again. */
const movedInParts = (document: Kept): { was: Y.Text; text: Y.Text; said: [string, unknown][]; changes: number } => {
  const [was, yjs] = [textIn(document), docFrom(proseModel.state(document))];
  const text = yjs.getText(TEXT);
  let changes = 0;
  yjs.on("update", () => { changes += 1; });
  const edit = new Transform(schema.node("doc", null, blocksIn(text)));
  const block = edit.doc.child(0);
  edit.insert(edit.doc.content.size, block).delete(0, block.nodeSize);
  stepsWritten(text, [[edit], { most: 500 }]);
  return { was, text, said: saidOf(yjs), changes };
};

test.each(["one", "**one**"])("[PROSE-19] [PROSE-26] a move of %s in several changes says of its letters and of its marker what they are, once each", (words) => {
  const { was, text, said, changes } = movedInParts(writtenAs(`${words}\n\ntwo`));

  expect(changes).toBeGreaterThan(1);
  expect(said).toStrictEqual(oneMoved(was, text));
});

test("[PROSE-26] a move in several changes says apart of letters that two people wrote which they are, also where their clocks go on", () => {
  const { was, text, said } = movedInParts(byTwo());

  expect(said).toStrictEqual(runs([idAt(text, 1), 1, idAt(was, 0)], [idAt(text, 2), 1, idAt(was, 1)], [idAt(text, 3), 1, idAt(was, 2)]));
});
