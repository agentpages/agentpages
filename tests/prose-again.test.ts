import { blocksIn, proseModel, sayRedone, schema, TEXT } from "@agentpages/prose";
import { Fragment, Slice } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { writeEdit } from "./support/body.ts";
import { blocksOf, docFrom, doneBy, editedIn, idAt, type Kept, keyOf, mergedInto, merging, refusalOf, save, writtenAs } from "./support/prose-live.ts";

/** The map of a document that says which letters are written again of which. */
const againOf = (yjs: Y.Doc): Y.Map<unknown> => yjs.getMap("again");

const REFUSED = { error: "InvalidParams", message: expect.stringContaining("letters written again") as unknown };

/** What is said of letters, as a key and a value. */
type Say = (ids: { own: Y.ID; other: Y.ID }) => [string, unknown];

/** What a person writes: letters at the start of the text, and what they say of them. `own` is the first of them, and `other` the first of the document. */
const saying = ([document, letters]: [Kept, string], say: Say): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const other = idAt(text, 0);
    text.insert(0, letters);
    const [key, value] = say({ own: idAt(text, 0), other });
    againOf(yjs).set(key, value);
  });

const LIES: [string, Say][] = [
  ["letters of another client", ({ own, other }) => [keyOf(other), `1.${keyOf(own)}`]],
  ["more letters than their writer wrote", ({ own, other }) => [keyOf(own), `9.${keyOf(other)}`]],
  ["letters that are not written yet", ({ own, other }) => [`${String(own.client)}.900`, `1.${keyOf(other)}`]],
  ["letters of a client that the document has not", ({ own }) => [keyOf(own), "1.77.0"]],
  ["letters that the document does not hold yet", ({ own, other }) => [keyOf(own), `1.${String(other.client)}.900`]],
  ["that letters are in place of some of themselves", ({ own }) => [`${String(own.client)}.${String(own.clock + 1)}`, `1.${String(own.client)}.${String(own.clock + 1)}`]],
  ["that letters are themselves", ({ own }) => [keyOf(own), `2.${keyOf(own)}`]],
  ["nothing of no letters", ({ own, other }) => [keyOf(own), `0.${keyOf(other)}`]],
  ["a number in two ways", ({ own, other }) => [`${String(own.client)}.0${String(own.clock)}`, `1.${keyOf(other)}`]],
  ["under a key that is no letter", ({ other }) => ["x", `1.${keyOf(other)}`]],
  ["a value that is no letters", ({ own }) => [keyOf(own), "x"]],
  ["a value that is no text", ({ own }) => [keyOf(own), 5]],
  ["a list of letters", ({ own, other }) => [keyOf(own), [`1.${keyOf(other)}`]]],
  ["more than a key", ({ own, other }) => [`x${keyOf(own)}`, `1.${keyOf(other)}`]],
  ["that letters are others than they read", ({ own, other }) => [keyOf(own), `1.${String(other.client)}.${String(other.clock + 1)}`]],
  ["more than letters", ({ own, other }) => [keyOf(own), `1.${keyOf(other)}x`]],
];

test.each(LIES)("[PROSE-26] an update that says %s is refused, and the document stays as it was", (_what, say) => {
  const document = writtenAs("words");

  expect(refusalOf(merging(document, saying([document, "wo"], say)))).toStrictEqual(REFUSED);
  expect(blocksOf(document)).toStrictEqual(["words"]);
});

test("[PROSE-19] a block that one change takes out, puts back under another name and then names as it was is written again of the one it was", () => {
  const document = writtenAs("one\n\ntwo");
  const first = idAt(docFrom(proseModel.state(document)).getText(TEXT), 0);
  const update = doneBy(document, (text) => {
    const edit = new Transform(schema.node("doc", null, blocksIn(text)));
    const one = edit.doc.child(0);
    edit.delete(0, one.nodeSize);
    const end = edit.doc.content.size;
    writeEdit(text, edit.insert(end, one.type.create({ ...one.attrs, id: "other" }, one.content)).setNodeAttribute(end, "id", one.attrs.id));
  });
  mergedInto(document, update);

  expect(blocksOf(document)).toStrictEqual(["two", "one"]);
  expect([...againOf(docFrom(proseModel.state(document))).values()]).toContain(`3.${keyOf(first)}`);
});

test("[PROSE-19] a block that the change which moves it gives its id to another as well is written again of the one it was", () => {
  const document = writtenAs("one\n\ntwo\n\nthree");
  const second = idAt(docFrom(proseModel.state(document)).getText(TEXT), 4);
  const update = doneBy(document, (text) => {
    const edit = new Transform(schema.node("doc", null, blocksIn(text)));
    const [one, two] = [edit.doc.child(0), edit.doc.child(1)];
    edit.setNodeAttribute(0, "id", two.attrs.id).delete(one.nodeSize, one.nodeSize + two.nodeSize);
    writeEdit(text, edit.insert(edit.doc.content.size, two));
  });
  mergedInto(document, update);

  expect([...againOf(docFrom(proseModel.state(document))).values()]).toContain(`3.${keyOf(second)}`);
});

test("[PROSE-26] what is said of letters written again is said once: an update that changes or deletes it is refused", () => {
  const document = writtenAs("words");
  mergedInto(document, saying([document, "w"], ({ own, other }) => [keyOf(own), `1.${keyOf(other)}`]));
  const [key = ""] = [...againOf(docFrom(proseModel.state(document))).keys()];
  const changes = [
    doneBy(document, (_text, yjs) => { againOf(yjs).delete(key); }),
    doneBy(document, (_text, yjs) => { againOf(yjs).clear(); }),
    doneBy(document, (_text, yjs) => { againOf(yjs).set(key, `1.${key}`); }),
  ];

  expect(changes.map((update) => refusalOf(merging(document, update)))).toStrictEqual([REFUSED, REFUSED, REFUSED]);
});

test("[PROSE-26] an update that puts something else among what is written again is refused", () => {
  const document = writtenAs("words");
  const strays = [
    saying([document, "wo"], ({ own }) => [keyOf(own), new Y.Map()]),
    doneBy(document, (_text, yjs) => { yjs.getArray("again").push(["x"]); }),
  ];

  expect(strays.map((update) => refusalOf(merging(document, update)))).toStrictEqual(
    Array.from({ length: 2 }, () => ({ error: "InvalidParams", message: expect.stringContaining("is not one of a document") as unknown })),
  );
});

test("[PROSE-19] of letters that are the same letter the Store leaves the first", () => {
  const document = writtenAs("words");
  mergedInto(document, saying([document, "wo- "], ({ own, other }) => [keyOf(own), `2.${keyOf(other)}`]));

  expect(blocksOf(document)).toStrictEqual(["wo- rds"]);
});

test("[PROSE-19] letters that a person deletes and brings back, while a restore brings them back too, are there once", () => {
  const document = writtenAs("one two");
  const earlier = [proseModel.state(document)];
  const person = docFrom(proseModel.state(document));
  const text = person.getText(TEXT);
  const undo = new Y.UndoManager(text);
  undo.on("stack-item-popped", ({ stackItem }) => { sayRedone(text, { undone: stackItem, rest: [], most: Infinity }); });
  text.delete(4, 3);
  mergedInto(document, Y.encodeStateAsUpdate(person));
  save(document, proseModel.restore(document, earlier));
  undo.undo();
  mergedInto(document, Y.encodeStateAsUpdate(person));

  expect(blocksOf(document)).toStrictEqual(["one two"]);
});

test("[PROSE-26] an update after which letters are in place of each other, by what two people say, is refused", () => {
  const document = writtenAs("words");
  const [one, two] = [docFrom(proseModel.state(document)), docFrom(proseModel.state(document))];
  for (const person of [one, two]) person.getText(TEXT).insert(0, "x");
  for (const person of [one, two]) mergedInto(document, Y.encodeStateAsUpdate(person));
  againOf(one).set(`${String(one.clientID)}.0`, `1.${String(two.clientID)}.0`);
  againOf(two).set(`${String(two.clientID)}.0`, `1.${String(one.clientID)}.0`);
  mergedInto(document, Y.encodeStateAsUpdate(one));

  expect(refusalOf(merging(document, Y.encodeStateAsUpdate(two)))).toStrictEqual({ error: "InvalidParams", message: expect.stringContaining("in place of each other") as unknown });
  expect(blocksOf(document)).toStrictEqual(["xwords"]);
});

test("[PROSE-26] a cycle partway through a run is still refused when the target client has a later entry", () => {
  const document = writtenAs("words");
  const [one, two] = [docFrom(proseModel.state(document)), docFrom(proseModel.state(document))];
  one.getText(TEXT).insert(0, "aaaaaaaaaa");
  two.getText(TEXT).insert(0, "aaaaaaaaaaaaaaaaaaaaa");
  mergedInto(document, Y.encodeStateAsUpdate(one));
  mergedInto(document, Y.encodeStateAsUpdate(two));
  againOf(two).set(`${String(two.clientID)}.3`, `1.${String(one.clientID)}.8`);
  againOf(two).set(`${String(two.clientID)}.20`, `1.${String(two.clientID)}.0`);
  mergedInto(document, Y.encodeStateAsUpdate(two));
  againOf(one).set(`${String(one.clientID)}.5`, `5.${String(two.clientID)}.0`);

  expect(refusalOf(proseModel.merge(document, { update: Y.encodeStateAsUpdate(one), by: { id: "user" } }))).toStrictEqual({ error: "InvalidParams", message: expect.stringContaining("in place of each other") as unknown });
});

test("[PROSE-19] of the copies of a letter the Store leaves the first that none was written in place of", () => {
  const document = writtenAs("abc");
  const person = docFrom(proseModel.state(document));
  const text = person.getText(TEXT);
  const first = idAt(text, 0);
  text.insert(3, "a");
  const second = idAt(text, 3);
  text.insert(2, "a");
  const third = idAt(text, 2);
  againOf(person).set(keyOf(second), `1.${keyOf(first)}`);
  againOf(person).set(keyOf(third), `1.${keyOf(second)}`);
  mergedInto(document, Y.encodeStateAsUpdate(person));

  expect(blocksOf(document)).toStrictEqual(["bac"]);
});

test("[PROSE-19] words that no block holds yet stay the same letters when they are split, so a thread stays on them", () => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  text.insert(0, "one two");
  const halves = new Slice(Fragment.from(["first", "second"].map((id) => schema.node("textblock", { id }))), 1, 1);
  writeEdit(text, new Transform(schema.node("doc", null, blocksIn(text))).replace(4, 4, halves).setNodeAttribute(0, "id", "first"));

  expect(Y.createRelativePositionFromTypeIndex(text, 5).item?.clock).toBe(4);
});

test("[PROSE-19] [PROSE-26] a delete takes only the copy it names when it comes before what says that letters are copies", () => {
  const document = writtenAs("words");
  const [writer, other] = [docFrom(proseModel.state(document)), docFrom(proseModel.state(document))];
  const first = idAt(writer.getText(TEXT), 0);
  writer.getText(TEXT).insert(0, "wo");
  mergedInto(document, Y.encodeStateAsUpdate(writer));
  const both = blocksOf(document);
  other.getText(TEXT).delete(0, 2);
  mergedInto(document, Y.encodeStateAsUpdate(other));
  const named = blocksOf(document);
  againOf(writer).set(keyOf(idAt(writer.getText(TEXT), 0)), `2.${keyOf(first)}`);
  mergedInto(document, Y.encodeStateAsUpdate(writer));

  expect([both, named, blocksOf(document)]).toStrictEqual([["wowords"], ["words"], ["words"]]);
});

/** What a person writes who writes the first two letters again, the second first, and says of each which it is, the last that they wrote first. */
const inTwoItems = (document: Kept): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const { client, clock } = idAt(text, 0);
    text.insert(0, "o");
    text.insert(0, "w");
    againOf(yjs).set(keyOf(idAt(text, 0)), `1.${String(client)}.${String(clock)}`);
    againOf(yjs).set(keyOf(idAt(text, 1)), `1.${String(client)}.${String(clock + 1)}`);
  });

test("[PROSE-19] what is said of the letters of one person counts in whatever order they say it", () => {
  const document = writtenAs("words");
  mergedInto(document, inTwoItems(document));

  expect(blocksOf(document)).toStrictEqual(["words"]);
});

test("[PROSE-19] a letter right after those that are written again is a letter of its own", () => {
  const document = writtenAs("words");
  mergedInto(document, saying([document, "wor"], ({ own, other }) => [keyOf(own), `2.${keyOf(other)}`]));

  expect(blocksOf(document)).toStrictEqual(["worrds"]);
});

/** A person with Yjs's undo, who says which letters it writes again. */
const undoerOf = (document: Kept): { person: Y.Doc; text: Y.Text; undo: Y.UndoManager } => {
  const person = docFrom(proseModel.state(document));
  const text = person.getText("prose");
  const undo = new Y.UndoManager(text, { captureTimeout: 0 });
  undo.on("stack-item-popped", ({ stackItem }) => { sayRedone(text, { undone: stackItem, rest: [], most: Infinity }); });
  return { person, text, undo };
};

const saidBy = (person: Y.Doc): string[] => [...againOf(person).values()].map(String);

test("[PROSE-19] an undo says once of all the letters in a row that it writes again which they are, and of a marker", () => {
  const document = writtenAs("one\n\ntwo");
  const { person, text, undo } = undoerOf(document);
  const [letter, marker] = [idAt(text, 0), idAt(text, 3)];
  text.delete(0, 4);
  undo.undo();

  expect(saidBy(person).toSorted()).toStrictEqual([`1.${keyOf(marker)}`, `3.${keyOf(letter)}`]);
});

test("[PROSE-19] letters that an undo writes again, of two that were apart, are said apart", () => {
  const document = writtenAs("one two");
  const { person, text, undo } = undoerOf(document);
  const { client, clock } = idAt(text, 0);
  person.transact(() => {
    text.delete(4, 2);
    text.delete(0, 2);
  });
  undo.undo();

  expect(new Set(saidBy(person))).toStrictEqual(new Set([`2.${String(client)}.${String(clock)}`, `2.${String(client)}.${String(clock + 4)}`]));
});

test("[PROSE-19] a restore says which letters it writes again, and nothing of letters that others wrote in their place", () => {
  const document = writtenAs("one two");
  const then = [proseModel.state(document)];
  const { client, clock } = idAt(docFrom(proseModel.state(document)).getText("prose"), 4);
  mergedInto(document, doneBy(document, (text) => { text.delete(0, 3); }));
  mergedInto(document, doneBy(document, (text) => {
    text.insert(0, "long words that go again");
    text.delete(0, 24);
    text.insert(0, "one");
  }));
  const same = proseModel.restore(document, then);
  mergedInto(document, doneBy(document, (text) => { text.delete(4, 3); }));
  save(document, proseModel.restore(document, then));

  expect(same).toBeNull();
  expect(saidBy(docFrom(proseModel.state(document)))).toStrictEqual([`3.${String(client)}.${String(clock)}`]);
  expect(blocksOf(document)).toStrictEqual(["one two"]);
});

test("[PROSE-19] a restore says nothing of letters that an agent wrote before it", () => {
  const document = writtenAs("one");
  const then = [proseModel.state(document)];
  for (const [find, text] of [["one", "two"], ["two", "one"]]) editedIn(document, { op: "replace", target: { find }, content: { text } });

  expect(proseModel.restore(document, then)).toBeNull();
});

test("[PROSE-26] an update that said something else of its letters before it was sent is not refused", () => {
  const document = writtenAs("words");
  mergedInto(document, doneBy(document, (text) => { text.insert(0, "wo"); }));
  const writer = docFrom(proseModel.state(document));
  const own = idAt(writer.getText(TEXT), 0);
  writer.clientID = own.client;
  const known = Y.encodeStateVector(writer);
  const other = keyOf(idAt(writer.getText(TEXT), 2));
  againOf(writer).set(keyOf(own), `2.${other}`);
  againOf(writer).set(keyOf(own), `1.${other}`);

  expect(refusalOf(merging(document, Y.encodeStateAsUpdate(writer, known)))).toBe("done");
});
