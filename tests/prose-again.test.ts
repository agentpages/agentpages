import { proseModel, sayRedone, TEXT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, doneBy, type Kept, mergedInto, refusalOf, save, writtenAs } from "./support/prose-live.ts";

/** The map of a document that says which letters are written again of which. */
const againOf = (yjs: Y.Doc): Y.Map<unknown> => yjs.getMap("again");

/** The letter at a place of the text. */
const letterAt = (text: Y.Text, at: number): Y.ID => Y.createRelativePositionFromTypeIndex(text, at).item ?? Y.createID(0, 0);

const REFUSED = { error: "InvalidParams", message: expect.stringContaining("letters written again") as unknown };

/** What is said of letters, as a key and a value. */
type Say = (ids: { own: Y.ID; other: Y.ID }) => [string, unknown];

/** What a person writes: letters at the start of the text, and what they say of them. `own` is the first of them, and `other` the first of the document. */
const saying = ([document, letters]: [Kept, string], say: Say): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const other = letterAt(text, 0);
    text.insert(0, letters);
    const [key, value] = say({ own: letterAt(text, 0), other });
    againOf(yjs).set(key, value);
  });

const keyOf = ({ client, clock }: Y.ID): string => `${String(client)}.${String(clock)}`;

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
];

test.each(LIES)("[PROSE-26] an update that says %s is refused, and the document stays as it was", (_what, say) => {
  const document = writtenAs("words");

  expect(refusalOf(proseModel.merge(document, saying([document, "wo"], say)))).toStrictEqual(REFUSED);
  expect(blocksOf(document)).toStrictEqual(["words"]);
});

test("[PROSE-26] what is said of letters written again is said once: an update that changes or deletes it is refused", () => {
  const document = writtenAs("words");
  mergedInto(document, saying([document, "x"], ({ own, other }) => [keyOf(own), `1.${keyOf(other)}`]));
  const [key = ""] = [...againOf(docFrom(proseModel.state(document))).keys()];
  const changes = [
    doneBy(document, (_text, yjs) => { againOf(yjs).delete(key); }),
    doneBy(document, (_text, yjs) => { againOf(yjs).clear(); }),
    doneBy(document, (_text, yjs) => { againOf(yjs).set(key, `1.${key}`); }),
  ];

  expect(changes.map((update) => refusalOf(proseModel.merge(document, update)))).toStrictEqual([REFUSED, REFUSED, REFUSED]);
});

test("[PROSE-26] an update that puts something else among what is written again is refused", () => {
  const document = writtenAs("words");
  const strays = [
    saying([document, "wo"], ({ own }) => [keyOf(own), new Y.Map()]),
    doneBy(document, (_text, yjs) => { yjs.getArray("again").push(["x"]); }),
  ];

  expect(strays.map((update) => refusalOf(proseModel.merge(document, update)))).toStrictEqual(
    Array.from({ length: 2 }, () => ({ error: "InvalidParams", message: expect.stringContaining("is not one of a document") as unknown })),
  );
});

test("[PROSE-19] letters that say they are those of someone else, and read otherwise, take nothing away", () => {
  const document = writtenAs("words");
  mergedInto(document, saying([document, "xy"], ({ own, other }) => [keyOf(own), `2.${keyOf(other)}`]));

  expect(blocksOf(document)).toStrictEqual(["xywords"]);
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
  undo.on("stack-item-popped", ({ stackItem }) => { sayRedone(text, stackItem); });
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

  expect(refusalOf(proseModel.merge(document, Y.encodeStateAsUpdate(two)))).toStrictEqual({ error: "InvalidParams", message: expect.stringContaining("in place of each other") as unknown });
  expect(blocksOf(document)).toStrictEqual(["xwords"]);
});

test("[PROSE-19] of the copies of a letter the Store leaves the first that none was written in place of", () => {
  const document = writtenAs("abc");
  const person = docFrom(proseModel.state(document));
  const text = person.getText(TEXT);
  const first = letterAt(text, 0);
  text.insert(3, "a");
  const second = letterAt(text, 3);
  text.insert(2, "a");
  const third = letterAt(text, 2);
  againOf(person).set(keyOf(second), `1.${keyOf(first)}`);
  againOf(person).set(keyOf(third), `1.${keyOf(second)}`);
  mergedInto(document, Y.encodeStateAsUpdate(person));

  expect(blocksOf(document)).toStrictEqual(["bac"]);
});
