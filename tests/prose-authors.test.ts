import { writeEdit } from "./support/body.ts";
import { decided, decisionWritten, proseModel, schema, spansOf } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { isObject } from "./support/json.ts";
import { blocksOf, doneBy, type Kept, mergedAs, linesOf, refusalOf, writtenAs } from "./support/prose-live.ts";
import { ANN, BEN, docOf, type Edit, suggesting } from "./support/suggested.ts";

const typing: Edit = (edit) => edit.insert(2, schema.text("xy"));

const removing: Edit = (edit) => edit.delete(1, 3);

const turning: Edit = (edit) => edit.setNodeAttribute(0, "kind", "heading");

const refused = { error: "InvalidParams", code: "not_author" };

const OF_WORDS: [string, Edit][] = [["words that come", typing], ["words that go", removing]];

const CHANGES: [string, Edit][] = [...OF_WORDS, ["what a block becomes", turning]];

test.each(OF_WORDS)("[PROSE-36] an editor suggests %s in the name of its person, and of nobody else", (_, change) => {
  const document = writtenAs("one two");
  const held = blocksOf(document);
  const others = [BEN, { id: "v-ann" }, { id: "v-ann", name: "Ben" }, { id: "agent" }];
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

test.each(OF_WORDS)("[PROSE-36] nobody adds %s to the suggestion of someone else", (_, change) => {
  const document = suggestedIn();

  expect(refusalOf(proseModel.merge(document, { update: suggesting(document, ["sugg1", BEN, change]), by: BEN }))).toMatchObject(refused);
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
