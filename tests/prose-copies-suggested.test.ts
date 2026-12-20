import { AGAIN, schema } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { writeEdit } from "./support/body.ts";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { checkpointed, copying, copyingAll, deciding, overlapping, suggestedIn, twoProposed } from "./support/copies-suggested.ts";
import { doneBy, type Kept, linesOf, mergedAs, writtenAs } from "./support/prose-live.ts";
import { ANN, BEN, docOf, suggesting } from "./support/suggested.ts";
import { commentedOn } from "./support/threads.ts";

const CAT = { id: "v-cat", name: "Cat" };

/** Rejects a suggestion as Ben, and leaves the document as a Store has it after a checkpoint. */
const rejectedBefore = (document: Kept, suggestion: string): void => {
  mergedAs(document, { update: doneBy(document, (text) => { deciding(text, [suggestion, false]); }), by: BEN });
  checkpointed(document);
};

/** The ids of the suggestions that a line names. */
const idsIn = (lines: readonly string[]): string[] => [...lines.join("\n").matchAll(/ s="(\w+)"/gu)].map(([, id = ""]) => id);

test("[PROSE-26] [PROSE-36] an entry counts up to the next one of its writer, so letters that two entries name are copies of the later one", () => {
  const { document, firsts } = twoProposed(["abxy", "cd"]);
  rejectedBefore(document, "all");
  mergedAs(document, { update: overlapping(document, firsts), by: BEN });

  expect(new Set(idsIn(linesOf(document))).size).toBe(2);
  expect(linesOf(document).map((line) => line.replaceAll(/ s="\w+"/gu, ""))).toStrictEqual(['<ins by="Ben">ab</ins><ins by="Ben">cd</ins>one two']);
});

/** What Cat sends that writes two letters, and then one that copies the first letter of the document. */
const catCopies = (document: Kept): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const { client, clock } = Y.createRelativePositionFromTypeIndex(text, 0).item ?? Y.createID(0, 0);
    text.insert(0, "zzo");
    yjs.getMap(AGAIN).set(`${String(yjs.clientID)}.2`, `1.${String(client)}.${String(clock)}`);
  });

test("[PROSE-26] [PROSE-36] an entry counts up to the next one of its own writer, and not of another", () => {
  const { document, firsts: [ab] } = twoProposed(["abxy", "cd"]);
  mergedAs(document, { update: catCopies(document), by: CAT });
  rejectedBefore(document, "all");
  mergedAs(document, { update: copying(document, ["abxy", ab]), by: BEN });

  expect(linesOf(document).map((line) => line.replaceAll(/ s="\w+"/gu, ""))).toStrictEqual(['<ins by="Ben">abxy</ins>zzone two']);
});

test("[PROSE-36] words of two suggestions that nobody can compare come back as two suggestions of who wrote them", () => {
  const { document, firsts: [ab, cd] } = twoProposed(["ab", "cd"]);
  rejectedBefore(document, "all");
  mergedAs(document, { update: copyingAll(document, [["ab", ab], ["cd", cd]]), by: BEN });

  expect(new Set(idsIn(linesOf(document))).size).toBe(2);
});

/** The ids of the suggestions of a document after Ben rejects Ann's word, and later writes it again. */
const idsWhenBack = (document: Kept, first: string): string[] => {
  rejectedBefore(document, "sugg1");
  mergedAs(document, { update: copying(document, ["ab", first]), by: BEN });
  return idsIn(linesOf(document));
};

/** The id that Ben's suggestion has when Ann's word comes back in a document with nothing else. */
const ownId = (): string => {
  const { document, first } = suggestedIn();
  return idsWhenBack(document, first)[0] ?? "";
};

test("[PROSE-36] words that nobody can compare come back as a suggestion with an id that no other has", () => {
  const taken = ownId();
  const { document, first } = suggestedIn();
  mergedAs(document, { update: suggesting(document, [taken, CAT, (edit) => edit.insert(2, schema.text("x"))]), by: CAT });

  expect(new Set(idsWhenBack(document, first)).size).toBe(2);
});

test("[PROSE-36] [PROSE-41] words that nobody can compare come back with their thread, and as a suggestion of who wrote them", () => {
  const { document, first } = suggestedIn();
  commentedOn(document, ["t1", { find: "ab" }]);
  rejectedBefore(document, "sugg1");
  mergedAs(document, { update: copying(document, ["ab", first]), by: BEN });

  expect(linesOf(document)).toStrictEqual([expect.stringMatching(/^<comment thread="t1"><ins s="(?!sugg1)\w{5}" by="Ben">ab<\/ins><\/comment>one two$/u)]);
});

test("[PROSE-36] words that someone else writes again while the proposed ones stand stay proposed by their author", () => {
  const { document, first } = suggestedIn();
  mergedAs(document, { update: copying(document, ["ab", first]), by: BEN });

  expect(linesOf(document)).toStrictEqual(['<ins s="sugg1" by="Ann">ab</ins>one two']);
});

type Moving = (edit: Transform, [one, two]: [Node, Node]) => Transform;

/** Ways to put the second of two blocks before the first in two steps, each writing a block in place of another. */
const MOVES: [string, Moving][] = [
  ["down, writing the block it lands after again", (edit, [one, two]) => edit.delete(0, one.nodeSize).replaceWith(0, two.nodeSize, [two, one])],
  ["up, writing the block it leaves again", (edit, [one, two]) => edit.replaceWith(0, one.nodeSize + two.nodeSize, one).insert(0, two)],
  ["across, each block written in the place of the other", (edit, [one, two]) => edit.replaceWith(0, one.nodeSize, two).replaceWith(two.nodeSize, two.nodeSize * 2, one)],
];

test.each(MOVES)("[PROSE-36] Ann's words stay hers when Ben moves a block in two steps: %s", (_, move) => {
  const document = writtenAs("one\n\ntwo\n\nlast");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, (edit) => edit.insert(2, schema.text("ab"))]), by: ANN });
  const moving = doneBy(document, (text) => {
    const edit = docOf(text);
    writeEdit(text, move(edit, [edit.doc.child(0), edit.doc.child(1)]));
  });
  mergedAs(document, { update: moving, by: BEN });

  expect(linesOf(document)).toStrictEqual(["two", 'o<ins s="sugg1" by="Ann">ab</ins>ne', "last"]);
});
