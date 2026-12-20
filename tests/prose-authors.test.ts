import { writeEdit } from "./support/body.ts";
import { decided, decisionWritten, proposed, proseModel, schema, spansOf, TEXT } from "@agentpages/prose";
import type { LiveAuthor } from "@agentpages/protocol";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { isObject } from "./support/json.ts";
import { counting } from "./support/prose.ts";
import { blocksOf, docFrom, doneBy, type Kept, markerOf, mergedAs, linesOf, refusalOf, writtenAs } from "./support/prose-live.ts";
import { ANN, BEN, docOf, type Edit, suggesting } from "./support/suggested.ts";

const typing: Edit = (edit) => edit.insert(2, schema.text("xy"));

const removing: Edit = (edit) => edit.delete(1, 3);

const turning: Edit = (edit) => edit.setNodeAttribute(0, "kind", "heading");

const refused = { error: "InvalidParams", code: "not_author" };

const OF_WORDS: [string, Edit][] = [["words that come", typing], ["words that go", removing]];

const CHANGES: [string, Edit][] = [...OF_WORDS, ["what a block becomes", turning]];

const BOTH: [string, Edit][] = [...OF_WORDS, ["a block that comes", (edit) => edit.insert(9, schema.node("textblock", { id: "block" }, schema.text("ab")))]];

test.each(BOTH)("[PROSE-36] an editor suggests %s in the name of its person, and of nobody else", (_, change) => {
  const document = writtenAs("one two");
  const held = blocksOf(document);
  const others = [BEN, { id: "v-ann" }, { id: "v-ann", name: "Ben" }, { id: "v-cat", name: "Ann" }, { id: "agent" }];
  const update = suggesting(document, ["sugg1", ANN, change]);

  expect(others.map((by) => refusalOf(proseModel.merge(document, { update, by })))).toMatchObject(others.map(() => refused));
  expect(blocksOf(document)).toStrictEqual(held);
  expect(refusalOf(proseModel.merge(document, { update, by: ANN }))).toBe("done");
});

/** A document in which someone suggests two letters. */
const suggestedIn = (): Kept => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, (edit) => edit.insert(6, schema.text("ab"))]), by: ANN });
  return document;
};

test.each<[string, Edit, string]>([
  ["words that come", typing, "ins"],
  ["words that go", removing, "del"],
])("[PROSE-36] nobody adds %s to the suggestion of someone else", (...[, change, kind]) => {
  const document = suggestedIn();
  const message = `The update adds \`${kind}\` to suggestion sugg1 in the name of someone else.`;

  expect(refusalOf(proseModel.merge(document, { update: suggesting(document, ["sugg1", BEN, change]), by: BEN }))).toStrictEqual({ ...refused, message });
});

test("[PROSE-36] nobody adds to the suggestion of someone else words of which they delete some at once", () => {
  const document = suggestedIn();
  const update = doneBy(document, (text, yjs) => {
    const clock = Y.getState(yjs.store, yjs.clientID);
    text.insert(1, "xy");
    spansOf(yjs).set("ben", { kind: "ins", s: "sugg1", by: BEN.id, name: BEN.name, runs: `${String(yjs.clientID)}.${String(clock)}.2` });
    text.delete(2, 1);
  });

  expect(refusalOf(proseModel.merge(document, { update, by: BEN }))).toMatchObject(refused);
});

test("[PROSE-36] an editor that suggests words after it added and removed a block, which Yjs forgot, is not refused", () => {
  const document = suggestedIn();
  const yjs = docFrom(proseModel.state(document));
  const text = yjs.getText(TEXT);
  text.insertEmbed(0, markerOf({ type: "textblock", id: "gone" }));
  text.delete(0, 1);
  writeEdit(text, proposed(typing(docOf(text)), { by: { s: "sugg2", ...BEN }, random: counting() }).edit);

  expect(refusalOf(proseModel.merge(document, { update: Y.encodeStateAsUpdate(yjs, Y.encodeStateVector(docFrom(proseModel.state(document)))), by: BEN }))).toBe("done");
});

test("[PROSE-36] words that someone else writes as a part of a suggestion are no part of it", () => {
  const document = suggestedIn();
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, typing]), by: BEN });

  expect(linesOf(document)).toStrictEqual(['oxyne t<ins s="sugg1" by="Ann">ab</ins>wo']);
});

test("[PROSE-36] [PROSE-38] someone else decides on a suggestion, and splits and joins its blocks", () => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, (edit) => turning(typing(edit))]), by: ANN });
  const acts = [
    doneBy(document, (text) => { writeEdit(text, docOf(text).split(5)); }),
    doneBy(document, (text) => { const edit = docOf(text); decided(edit, { suggestion: "sugg1", accept: true }); decisionWritten(text, [[edit], {}]); }),
  ];

  expect(acts.map((update) => refusalOf(proseModel.merge(document, { update, by: BEN })))).toStrictEqual(["done", "done"]);
});

test.each([[true, "one tabwo"], [false, "one two"]])("[PROSE-36] [PROSE-38] what someone else decides of a suggestion holds (accept %s)", (accept, line) => {
  const document = suggestedIn();
  mergedAs(document, { update: doneBy(document, (text) => { const edit = docOf(text); decided(edit, { suggestion: "sugg1", accept }); decisionWritten(text, [[edit], {}]); }), by: BEN });

  expect(linesOf(document)).toStrictEqual([line]);
});

/** What an editor sends that says what someone else proposed of the last letter or marker of a document too. */
const borrowing = (document: Kept): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const spans = spansOf(yjs);
    const [entry] = [...spans.values()];
    const { client, clock } = Y.createRelativePositionFromTypeIndex(text, text.length - 1).item ?? Y.createID(0, 0);
    spans.set("borrowed", { ...(isObject(entry) && entry), runs: `${String(client)}.${String(clock)}.1` });
  });

/** What becomes of a document in which someone else says more in the name of who suggested something in its first block. */
const borrowed = (change: Edit): string[][] => {
  const document = writtenAs("one two\n\nthree");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, change]), by: ANN });
  const held = blocksOf(document);
  mergedAs(document, { update: borrowing(document), by: BEN });
  return [held, blocksOf(document)];
};

test.each(CHANGES)("[PROSE-36] nobody says %s, as someone else proposed it, of another block", (_, change) => {
  const [held, after] = borrowed(change);

  expect(after).toStrictEqual(held);
});

/** What an editor sends when its person undoes what they proposed of a block. */
const undoing = (document: Kept): Uint8Array =>
  doneBy(document, (_, yjs) => {
    const [key] = [...spansOf(yjs)].find(([, entry]) => isObject(entry) && entry.kind === "set") ?? [""];
    spansOf(yjs).delete(key);
  });

test("[PROSE-36] a person who splits a block while its author undoes what they proposed of it is not refused, and it stays undone", () => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, turning]), by: ANN });
  const split = borrowing(document);
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, typing]), by: ANN });
  mergedAs(document, { update: undoing(document), by: ANN });
  const held = blocksOf(document);
  mergedAs(document, { update: split, by: BEN });

  expect(held).toStrictEqual([expect.not.stringContaining("set=")]);
  expect(blocksOf(document)).toStrictEqual(held);
});

test.each([ANN, { id: "v-cat" }])("[PROSE-36] what someone says that another person would make of a block is not said", (by) => {
  const document = writtenAs("one two");
  const held = blocksOf(document);
  mergedAs(document, { update: suggesting(document, ["sugg1", by, turning]), by: BEN });

  expect(blocksOf(document)).toStrictEqual(held);
});

/** What an editor sends that goes on with Ann's suggestion, and may begin another, each in the name of an author. */
const goingOn = (document: Kept, authors: readonly LiveAuthor[]): Uint8Array =>
  doneBy(document, (text) => {
    authors.forEach((author, at) => { writeEdit(text, proposed(docOf(text).insert(1 + at, schema.text("xy")), { by: { s: `sugg${String(at + 1)}`, ...author }, random: counting() }).edit); });
  });

test.each<[string, LiveAuthor, LiveAuthor[]]>([
  ["a new one under a name they had before", { ...ANN, name: "Anna" }, [ANN, ANN]],
  ["one under a name they never had", ANN, [{ ...ANN, name: "Zed" }]],
  ["one under the name of its author and the id of another", BEN, [{ ...BEN, name: "Ann" }]],
])("[PROSE-36] a person who goes on with a suggestion is refused %s", (...[, by, authors]) => {
  const document = suggestedIn();

  expect(refusalOf(proseModel.merge(document, { update: goingOn(document, authors), by }))).toMatchObject(refused);
});

test("[PROSE-36] a person whose name changed goes on with a suggestion under the name they made it with", () => {
  const document = suggestedIn();
  mergedAs(document, { update: goingOn(document, [ANN]), by: { ...ANN, name: "Anna" } });

  expect(linesOf(document)).toStrictEqual(['<ins s="sugg1" by="Ann">xy</ins>one t<ins s="sugg1" by="Ann">ab</ins>wo']);
});

/** What an editor sends that says Ann proposes to add the letters that she proposes to remove. */
const comingWhereGoing = (document: Kept): Uint8Array =>
  doneBy(document, (_, yjs) => {
    const spans = spansOf(yjs);
    const [entry] = [...spans.values()];
    spans.set("again", { ...(isObject(entry) && entry), kind: "ins" });
  });

test("[PROSE-36] nobody says of letters another kind of what their author proposed of them", () => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, removing]), by: ANN });
  const held = linesOf(document);
  mergedAs(document, { update: comingWhereGoing(document), by: BEN });

  expect(linesOf(document)).toStrictEqual(held);
});

/** What an editor sends that says again what Ann proposed, under another key, as an editor that splits a block does. */
const restating = (document: Kept): Uint8Array =>
  doneBy(document, (_, yjs) => {
    const [entry] = [...spansOf(yjs).values()];
    spansOf(yjs).set("restated", { ...(isObject(entry) && entry) });
  });

test("[PROSE-36] what someone says again of letters whose author took them back meanwhile is not refused, and they stay gone", () => {
  const document = suggestedIn();
  const restated = restating(document);
  mergedAs(document, { update: doneBy(document, (text, yjs) => { text.delete(5, 2); spansOf(yjs).clear(); }), by: ANN });

  expect(refusalOf(proseModel.merge(document, { update: restated, by: BEN }))).toBe("done");
  expect(linesOf(document)).toStrictEqual(["one two"]);
});

test("[PROSE-36] what someone says again of letters, as their author proposed them, stays proposed", () => {
  const document = suggestedIn();
  const held = linesOf(document);
  mergedAs(document, { update: restating(document), by: BEN });

  expect(linesOf(document)).toStrictEqual(held);
  expect(spansOf(docFrom(proseModel.state(document))).has("restated")).toBe(true);
});

/** What an editor sends that writes letters after the last block, and says Ann proposed them. */
const trailing = (document: Kept): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const [entry] = [...spansOf(yjs).values()];
    text.insert(text.length, "zz");
    spansOf(yjs).set("borrowed", { ...(isObject(entry) && entry), runs: `${String(yjs.clientID)}.${String(Y.getState(yjs.store, yjs.clientID) - 2)}.2` });
  });

test("[PROSE-36] [PROSE-27] what someone says in the name of another, of letters that no block ends, is no part of it", () => {
  const document = suggestedIn();
  mergedAs(document, { update: trailing(document), by: BEN });

  expect(linesOf(document)).toStrictEqual(['one t<ins s="sugg1" by="Ann">ab</ins>wo', "zz"]);
});

test("[PROSE-36] an update with a suggestion that no document can read is refused as malformed", () => {
  const document = writtenAs("one two");
  const update = doneBy(document, (_, yjs) => { spansOf(yjs).set("odd", { kind: "ins", s: "sugg1", by: "v-ann", name: "Ann", runs: "1.0.1", color: "red" }); });

  expect(refusalOf(proseModel.merge(document, { update, by: ANN }))).toMatchObject({ error: "InvalidParams", message: "The update is not one of a document: A document has no field color on a ins." });
});
