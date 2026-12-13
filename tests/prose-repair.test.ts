import { blocksIn, insertBlocks, proseModel, runsIn, schema, TEXT, Unreadable } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, doneBy, editedIn, idsOf, type Kept, kept, markerOf, mergedInto, noticesOf, removeBlock, writtenAs } from "./support/prose-live.ts";

/** The id that a document of a session gives to a block that came without one. */
const idGiven = (document: Kept): string | undefined => {
  mergedInto(document, doneBy(document, (text) => { text.insertEmbed(0, markerOf({ type: "textblock" })); }));
  return idsOf(document)[0];
};

test("[PROSE-14] the ids that a document gives are others in another document, and after another change", () => {
  const [one, other]: [Kept, Kept] = [{ session: "one", parts: [] }, { session: "other", parts: [] }];
  const ids = [idGiven(one), idGiven(other), idGiven(one)];

  expect(new Set(ids).size).toBe(3);
  expect(ids).not.toContain(null);
});

test("[PROSE-13] letters typed right before a divider are a paragraph before it", () => {
  const document = writtenAs("---\n\nend");
  const notices = noticesOf(document, doneBy(document, (text) => { text.insert(0, "new"); }));

  expect(blocksOf(document)).toStrictEqual(["new", "---", "end"]);
  expect(notices.flat()).toStrictEqual([expect.stringContaining("given a paragraph")]);
  expect(runsIn(docFrom(proseModel.state(document)).getText(TEXT))[0]?.marker?.get("id")).toStrictEqual(expect.stringMatching(/^[a-z][a-z2-9]{4}$/u));
});

test("[PROSE-13] letters typed where a block before a divider was removed are a paragraph of their own", () => {
  const document = writtenAs("one\n\n---");
  mergedInto(document, doneBy(document, (text) => { removeBlock(text, 0); }));
  mergedInto(document, doneBy(document, (text) => { text.insert(0, "new"); }));

  expect(blocksOf(document)).toStrictEqual(["new", "---"]);
});

test("[PROSE-13] the letters of a block before a divider whose marker alone is removed keep a paragraph", () => {
  const document = writtenAs("one\n\n---");
  const notices = noticesOf(document, doneBy(document, (text) => { text.delete(3, 1); }));

  expect(blocksOf(document)).toStrictEqual(["one", "---"]);
  expect(notices.flat()).toStrictEqual([expect.stringContaining("given a paragraph")]);
});

test("[PROSE-13] letters before a divider that nothing ends are read on their own, and the divider after them", () => {
  const text = docFrom(proseModel.state(writtenAs("---\n\nend"))).getText(TEXT);
  text.insert(0, "new");

  expect(runsIn(text).map(({ marker, start }) => [marker?.get("type"), start])).toStrictEqual([[undefined, 0], ["divider", 3], ["textblock", 4]]);
});

test("[PROSE-12] a text that holds what is neither a letter nor a block cannot be read", () => {
  const text = new Y.Doc().getText(TEXT);
  text.insertEmbed(0, { image: "x" });

  expect(() => blocksIn(text)).toThrow(new Unreadable("A document has no object in a text."));
});

test("[PROSE-12] blocks are written into the text of a document, and into no other", () => {
  expect(() => { insertBlocks(new Y.Text(), [0, [schema.nodes.divider.create()]]); }).toThrow(new TypeError("The text is in no document."));
});

test("[PROSE-15] an agent that makes a block another kind leaves its depth to the person who changes that meanwhile", () => {
  const document = writtenAs("- one\n- two");
  const update = doneBy(document, (text) => { runsIn(text)[1]?.marker?.set("depth", 1); });
  editedIn(document, { op: "replace", target: { find: "two" }, content: { markdown: "1. two" } });
  mergedInto(document, update);

  expect(blocksOf(document)).toStrictEqual(["- one", "  1. two"]);
});

test("[PROSE-14] an empty id is none, and the blocks after it are edited where they are", () => {
  const document = writtenAs("one\n\ntwo\n\nthree");
  const change = mergedInto(document, doneBy(document, (text) => { runsIn(text)[0]?.marker?.set("id", ""); }));
  editedIn(document, { op: "replace", target: { find: "two" }, content: { text: "2" } });

  expect(change?.notices).toStrictEqual(["Blocks without an id of their own got one: 1."]);
  expect(blocksOf(document)).toStrictEqual(["one", "2", "three"]);
});

test("[PROSE-13] letters of several styles that no block ends are named as one line in the notice", () => {
  const document = kept();
  const notices = noticesOf(document, doneBy(document, (text) => {
    text.insert(0, "some ");
    text.insert(5, "bold", { bold: {} });
    text.insert(9, " words", { bold: null });
  }));

  expect(notices.flat().join(" ")).toContain("some bold words");
  expect(blocksOf(document)).toStrictEqual(["some bold words"]);
});

test("[PROSE-14] of blocks that a person gives one id, the first keeps it", () => {
  const document = writtenAs("one\n\ntwo\n\nthree");
  const [first, , third] = idsOf(document);
  const change = mergedInto(document, doneBy(document, (text) => { runsIn(text)[1]?.marker?.set("id", first); }));

  expect(idsOf(document)).toStrictEqual([first, expect.stringMatching(/^[a-z][a-z2-9]{4}$/u), third]);
  expect(new Set(idsOf(document)).size).toBe(3);
  expect(change?.notices).toStrictEqual(["Blocks without an id of their own got one: 1."]);
});

test("[PROSE-12] a person who changes one attribute twice before it is sent is not refused", () => {
  const document = writtenAs("- one\n- two");
  const yjs = docFrom(proseModel.state(document));
  const before = Y.encodeStateVector(yjs);
  for (const depth of [2, 1]) runsIn(yjs.getText(TEXT))[1]?.marker?.set("depth", depth);
  mergedInto(document, Y.encodeStateAsUpdate(yjs, before));

  expect(blocksOf(document)).toStrictEqual(["- one", "  - two"]);
});

/** What a person writes first into a document: a block of an id, and letters after it that no block ends. */
const withLettersAfter = (id: string): Kept => {
  const [document, yjs] = [kept(), new Y.Doc()];
  yjs.clientID = 5;
  const text = yjs.getText(TEXT);
  text.insertEmbed(0, markerOf({ type: "textblock", id }));
  text.insert(1, "loose");
  mergedInto(document, Y.encodeStateAsUpdate(yjs));
  return document;
};

test("[PROSE-14] an id that the Store draws for a block is none that another block has", () => {
  const [, drawn = ""] = idsOf(withLettersAfter("aaaaa"));
  const [first, second] = idsOf(withLettersAfter(drawn));

  expect(first).toBe(drawn);
  expect(second).toStrictEqual(expect.stringMatching(/^[a-z][a-z2-9]{4}$/u));
  expect(second).not.toBe(drawn);
});
