import { writeEdit } from "./support/body.ts";
import { AGAIN, proseModel, schema, spansOf, suggestionsIn, TEXT } from "@agentpages/prose";
import { Schema } from "prosemirror-model";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, doneBy, type Kept, linesOf, mergedAs, personAt, refusalOf, writtenAs } from "./support/prose-live.ts";
import { ANN, BEN, docOf, type Edit, suggesting } from "./support/suggested.ts";
import { checkpointed, copying, deciding, suggestedIn, twoProposed, undecided } from "./support/copies-suggested.ts";

/** A document as a Store has it that keeps no update of it. */
const compacted = (document: Kept): Kept => ({ ...document, parts: [proseModel.state(document)] });

const withBlock: Edit = (edit) => edit.insert(9, schema.node("textblock", { id: "block" }, schema.text("ab")));

const rejecting = (text: Y.Text): void => { deciding(text, ["sugg1", false]); };

/** Ben rejects the word. */
const rejectedByBen = (document: Kept): void => { mergedAs(document, { update: doneBy(document, rejecting), by: BEN }); };

/** That document, after Ben rejected the word and the Store made a checkpoint. */
const rejectedBefore = (): ReturnType<typeof suggestedIn> => {
  const { document, first } = suggestedIn();
  rejectedByBen(document);
  checkpointed(document);
  return { document, first };
};

const NOT_COPIES = { error: "InvalidParams", message: expect.stringContaining("others than they read") as unknown };

test.each<[string, string, (document: Kept) => void]>([
  ["stand", "ZZ", () => {}],
  ["are gone, while the Store has what was written", "ZZ", rejectedByBen],
  ["are gone, while the Store has what was written, and one of them reads as its letter", "aZ", rejectedByBen],
  [
    "are gone, while the Store has what was written and a checkpoint after that",
    "ZZ",
    (document) => {
      const written = proseModel.state(document);
      rejectedByBen(document);
      document.parts = [written, proseModel.state(document)];
    },
  ],
])("[PROSE-26] [PROSE-36] letters that someone else says are copies of proposed ones, and read otherwise, are refused when those %s", (...[, letters, before]) => {
  const { document, first } = suggestedIn();
  before(document);

  expect(refusalOf(proseModel.merge(document, { update: copying(document, [letters, first]), by: BEN }))).toStrictEqual(NOT_COPIES);
});

test("[PROSE-34] [PROSE-36] words whose entry an editor writes twice in one update are proposed by who wrote them, each named once", () => {
  const { document, first } = rejectedBefore();
  const update = doneBy(document, (text, yjs) => {
    undecided(yjs);
    const key = `${String(yjs.clientID)}.${String(Y.getState(yjs.store, yjs.clientID))}`;
    text.insert(0, "ZZ");
    for (const entry of [`1.${first}`, `2.${first}`]) yjs.getMap(AGAIN).set(key, entry);
  });
  mergedAs(document, { update, by: BEN });

  expect(linesOf(document)).toStrictEqual([expect.stringMatching(/by="Ben">ZZ<\/ins>one two$/u)]);
  expect([...spansOf(docFrom(proseModel.state(document))).values()]).toStrictEqual([expect.objectContaining({ kind: "ins", by: BEN.id, runs: expect.stringMatching(/^\d+\.\d+\.2$/u) as unknown })]);
});

test("[PROSE-26] an entry that an editor writes before its letters, which are the last it writes, says of them what they copy", () => {
  const { document, first } = suggestedIn();
  const update = doneBy(document, (text, yjs) => {
    yjs.getMap(AGAIN).set(`${String(yjs.clientID)}.${String(Y.getState(yjs.store, yjs.clientID) + 1)}`, `2.${first}`);
    text.insert(0, "ab");
  });
  mergedAs(document, { update, by: BEN });

  expect(linesOf(document)).toStrictEqual(['<ins s="sugg1" by="Ann">ab</ins>one two']);
});

test("[PROSE-26] an emoji that an update wrote into the middle of is still told by what the Store keeps, so a copy of it is taken", () => {
  const { document, firsts: [emoji] } = twoProposed(["\u{1F600}", "z"]);
  mergedAs(document, { update: doneBy(document, (text) => { text.insert(7, "X"); }), by: BEN });

  expect(proseModel.merge(document, { update: copying(document, ["\u{1F600}", emoji]), by: BEN })).toMatchObject({ ok: true });
});

test("[PROSE-34] [PROSE-36] a block that someone else proposed stays theirs, with its words, when a person moves it, whose editor says nothing of it in `spans`", () => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, withBlock]), by: ANN });
  const moved = doneBy(document, (text) => {
    const edit = docOf(text);
    const block = edit.doc.child(1);
    writeEdit(text, edit.delete(9, 9 + block.nodeSize).insert(0, block));
  });
  const [before, sent] = [docFrom(proseModel.state(document)), docFrom(proseModel.state(document))];
  Y.applyUpdate(sent, moved);
  mergedAs(document, { update: moved, by: BEN });

  expect(spansOf(sent).toJSON()).toStrictEqual(spansOf(before).toJSON());
  expect(blocksOf(document)).toStrictEqual(["ins=sugg1 ab", "one two"]);
});

test("[PROSE-36] words that their author took back before a checkpoint are of the same suggestion when they undo that", () => {
  const { document } = suggestedIn();
  const ann = personAt(document, ANN);
  rejecting(ann.text);
  ann.save();
  checkpointed(document);
  ann.history.undo();
  ann.save();

  expect(linesOf(document)).toStrictEqual(['one t<ins s="sugg1" by="Ann">ab</ins>wo']);
});

test("[PROSE-36] an empty block that a person rejected before a checkpoint is its author's when they undo that, for no letter comes back with it", () => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, (edit) => edit.insert(9, schema.node("textblock", { id: "block" }))]), by: ANN });
  const ben = personAt(document, BEN);
  deciding(ben.text, ["sugg1", false]);
  ben.save();
  checkpointed(document);
  ben.history.undo();
  ben.save();

  expect(blocksOf(document)).toStrictEqual(["one two", "ins=sugg1"]);
});

test("[PROSE-36] words that are said to be copies of proposed ones which nobody can compare are proposed by who wrote them", () => {
  const { document, first } = rejectedBefore();
  mergedAs(document, { update: copying(document, ["ZZ", first]), by: BEN });

  expect(linesOf(document)).toStrictEqual([expect.stringMatching(/^<ins s="(?!sugg1)\w{5}" by="Ben">ZZ<\/ins>one two$/u)]);
});

test.each<[string, { held: string[]; accept: boolean; change: Edit }]>([
  ["words that a person rejected", { held: ['one <ins s="own" by="Ben">ab</ins>two'], accept: false, change: (edit) => edit.insert(5, schema.text("ab")) }],
  ["words in place of others that a person rejected", { held: ['on<del s="sugg1" by="Ann">e</del><ins s="own" by="Ben">ab</ins> two'], accept: false, change: (edit) => edit.delete(3, 4).insert(3, schema.text("ab")) }],
  ["words that a person let go", { held: ['<del s="own" by="Ben">one</del> two'], accept: true, change: (edit) => edit.delete(1, 4) }],
  ["blocks that a person rejected", { held: ["one two", '<ins s="own" by="Ben">ab</ins>'], accept: false, change: withBlock }],
])("[PROSE-36] [PROSE-38] %s before a checkpoint are proposed in their name when they undo that", (_, { held, accept, change }) => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, change]), by: ANN });
  const ben = personAt(document, BEN);
  deciding(ben.text, ["sugg1", accept]);
  ben.save();
  const left = linesOf(document);
  checkpointed(document);
  ben.history.undo();
  ben.save();
  const undone = linesOf(document).map((line) => line.replaceAll(/s="(?!sugg1)\w{5}"/gu, 's="own"'));
  ben.history.redo();
  ben.save();

  expect([undone, linesOf(document)]).toStrictEqual([held, left]);
});

test("[PROSE-36] a block that a person rejected before a checkpoint is theirs as a whole when they undo that", () => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, withBlock]), by: ANN });
  const ben = personAt(document, BEN);
  rejecting(ben.text);
  ben.save();
  checkpointed(document);
  ben.history.undo();
  ben.save();
  const all = suggestionsIn(docOf(docFrom(proseModel.state(document)).getText(TEXT)).doc);

  expect([...all.values()]).toStrictEqual([{ ...BEN, s: expect.not.stringMatching("sugg1") as unknown }]);
});

test("[PROSE-36] words that come back in several updates are one suggestion", () => {
  const { document, first } = rejectedBefore();
  const [client, clock] = first.split(".").map(Number);
  const second = `${String(client)}.${String(Number(clock) + 1)}`;
  mergedAs(document, { update: copying(document, ["b", second]), by: BEN });
  mergedAs(document, { update: copying(document, ["a", first]), by: BEN });

  expect(linesOf(document)).toStrictEqual([expect.stringMatching(/^<ins s="\w{5}" by="Ben">ab<\/ins>one two$/u)]);
});

test.each<[string, { proposal: string; change: Edit }]>([
  ["words", { proposal: 'one <ins s="sugg1" by="Ann">ab</ins>two', change: (edit) => edit.insert(5, schema.text("ab")) }],
  ["words in place of others", { proposal: 'on<del s="sugg1" by="Ann">e</del><ins s="sugg1" by="Ann">ab</ins> two', change: (edit) => edit.delete(3, 4).insert(3, schema.text("ab")) }],
])("[PROSE-36] [PROSE-38] a person who undoes that they rejected %s brings them back in the name of their author", (_, { proposal, change }) => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, change]), by: ANN });
  const ben = personAt(document);
  rejecting(ben.text);
  ben.save();
  const rejected = linesOf(document);
  ben.history.undo();
  ben.save();

  expect([rejected, linesOf(document)]).toStrictEqual([["one two"], [proposal]]);
});

test("[PROSE-36] proposed words that someone else writes again twice before they save stay proposed", () => {
  const { document, first } = suggestedIn();
  const twice = doneBy(document, (text, yjs) => {
    const [client, next] = [String(yjs.clientID), Y.getState(yjs.store, yjs.clientID)];
    const again = yjs.getMap(AGAIN);
    text.delete(5, 2);
    text.insert(0, "ab");
    again.set(`${client}.${String(next)}`, `2.${first}`);
    text.delete(0, 2);
    text.insert(0, "ab");
    again.set(`${client}.${String(next + 3)}`, `2.${client}.${String(next)}`);
  });
  mergedAs(document, { update: twice, by: BEN });

  expect(linesOf(document)).toStrictEqual(['<ins s="sugg1" by="Ann">ab</ins>one two']);
});

test("[PROSE-36] words that their author moved while someone else did are still also where the first ones are gone", () => {
  const { document, first } = suggestedIn();
  const [others, own] = [copying(document, ["ab", first]), copying(document, ["ab", first])];
  const store = compacted(document);
  mergedAs(store, { update: own, by: ANN });
  const later = compacted(store);
  mergedAs(later, { update: others, by: BEN });

  expect(linesOf(later)).toStrictEqual(['<ins s="sugg1" by="Ann">ab</ins>one two']);
});

/** Takes back all that was suggested, as its author's editor does. */
const withdrawn = (document: Kept): Uint8Array =>
  doneBy(document, (_, yjs) => {
    const spans = spansOf(yjs);
    spans.forEach((_entry, key) => { spans.delete(key); });
  });

test.each<[string, Edit]>([
  ["remove", (edit) => edit.delete(0, 9)],
  ["add", (edit) => edit.insert(0, schema.node("textblock", null, schema.text("new")))],
])("[PROSE-36] a person who splits a block while its author undoes the proposal to %s it is not refused", (_, change) => {
  const document = writtenAs("one two\n\nthree");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, change]), by: ANN });
  const split = doneBy(document, (text) => { writeEdit(text, docOf(text).split(2)); });
  mergedAs(document, { update: withdrawn(document), by: ANN });

  expect(refusalOf(proseModel.merge(document, { update: split, by: BEN }))).toBe("done");
  expect(blocksOf(document).join("\n")).not.toContain("sugg1");
  expect(linesOf(document).join("\n")).not.toContain("sugg1");
});

/** How many spans are read while a suggested letter is merged into a document in which so many suggestions were made before. */
const spansReadAfter = (suggestions: number): number => {
  const document = writtenAs("one two");
  for (let at = 0; at < suggestions; at += 1) mergedAs(document, { update: suggesting(document, [`s${String(at).padStart(4, "0")}`, ANN, (edit) => edit.insert(2, schema.text("x"))]), by: ANN });
  const update = suggesting(document, ["benbn", BEN, (edit) => edit.insert(1, schema.text("y"))]);
  const read = vi.spyOn(Schema.prototype, "mark");
  mergedAs(document, { update, by: BEN });
  const { length } = read.mock.calls;
  read.mockRestore();
  return length;
};

test("[LIVE-3] a suggested letter costs as much after 100 suggestions as after 10", () => {
  expect(spansReadAfter(100)).toBe(spansReadAfter(10));
});

test("[PROSE-36] a person whose name changed goes on with what they suggested, and splits it", () => {
  const document = writtenAs("one two");
  const renamed = { ...ANN, name: "Anna" };
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, (edit) => edit.insert(6, schema.text("ab")).setNodeAttribute(0, "kind", "heading")]), by: ANN });
  mergedAs(document, { update: doneBy(document, (text) => { writeEdit(text, docOf(text).split(5)); }), by: renamed });
  mergedAs(document, { update: suggesting(document, ["sugg1", renamed, (edit) => edit.insert(2, schema.text("xy"))]), by: renamed });

  expect(linesOf(document)).toStrictEqual(['o<ins s="sugg1" by="Anna">xy</ins>ne', 't<ins s="sugg1" by="Ann">ab</ins>wo']);
  expect(blocksOf(document)).toStrictEqual([expect.stringContaining("set=sugg1"), expect.stringContaining("set=sugg1")]);
});

test.each<[string, Edit]>([
  ["become", (edit) => edit.setNodeAttribute(0, "kind", "heading")],
  ["be removed", (edit) => edit.delete(0, 9)],
])("[PROSE-36] both halves of a block that someone else splits would %s, as its author proposed", (_, change) => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, change]), by: ANN });
  mergedAs(document, { update: doneBy(document, (text) => { writeEdit(text, docOf(text).split(5)); }), by: BEN });

  expect(blocksOf(document)).toStrictEqual([expect.stringContaining("=sugg1"), expect.stringContaining("=sugg1")]);
});
