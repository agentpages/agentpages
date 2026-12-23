import { blocksIn, coversIn, decided, decisionWritten, proposed, proseModel, schema, spansOf, TEXT } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import type { DocOp, LiveAuthor, LiveBrought } from "@agentpages/protocol";
import { describe, expect, test } from "vitest";
import { writeEdit } from "./support/body.ts";
import { isObject } from "./support/json.ts";
import { counting, NAMES } from "./support/prose.ts";
import { asking, blocksOf, docFrom, doneBy, idsOf, type Kept, linesOf, mergedAs, mergedInto, readText, refusalOf, save, worked, writtenAs, MAX_UPDATE_BYTES } from "./support/prose-live.ts";
import { ANN, docOf, suggesting } from "./support/suggested.ts";

const START = "We ship on Friday.\n\nOld line\n\n| a | b |\n|---|---|\n| c | d |";

type Suggesting = (ids: readonly string[]) => DocOp;

const suggested = (opOf: Suggesting): Kept => {
  const document = writtenAs(START);
  const op = opOf(idsOf(document));
  save(document, worked(proseModel.edit(document, { edit: { ops: [op], suggest: true, names: NAMES }, by: { id: "v-ann", name: "Ann" }, maxUpdateBytes: MAX_UPDATE_BYTES })).change);
  return document;
};

/** What an editor sends when its person decides on every suggestion. */
const deciding = (document: Kept, accept: boolean): Uint8Array =>
  doneBy(document, (text) => {
    const edit = new Transform(schema.node("doc", null, blocksIn(text)));
    decided(edit, { suggestion: "all", accept });
    decisionWritten(text, [[edit], {}]);
  });

const OTHER_WORDS: Suggesting = () => ({ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } });

const MORE_WORDS: Suggesting = () => ({ op: "insert", at: { find: "ship" }, side: "after", content: { text: " it" } });

const SUGGESTIONS: [string, Suggesting][] = [
  ["other words", OTHER_WORDS],
  ["more words", MORE_WORDS],
  ["fewer words", () => ({ op: "delete", target: { find: " on Friday" } })],
  ["a new block", ([first = ""]) => ({ op: "insert", at: { blocks: [first] }, side: "after", content: { markdown: "New line" } })],
  ["no more of a block", ([, second = ""]) => ({ op: "delete", target: { blocks: [second] }, force: true })],
  ["a new row", ([, , table = ""]) => ({ op: "insert", at: { blocks: [table], row: 2 }, side: "after", content: { markdown: "| e | f |" } })],
  ["no more of a row", ([, , table = ""]) => ({ op: "delete", target: { blocks: [table], row: 2 }, force: true })],
];

describe.each(SUGGESTIONS)("two people decide on %s at once", (_, opOf) => {
  test.each([true, false])("[PROSE-38] [DOC-68] the first decision that the Store has holds, and the second is told (accepted first: %s)", (accept) => {
    const document = suggested(opOf);
    const alone = suggested(opOf);
    mergedInto(alone, deciding(alone, accept));
    const updates = [accept, !accept].map((each) => deciding(document, each));
    const notices = updates.map((update) => mergedInto(document, update)?.notices);

    expect(readText(document)).toBe(readText(alone));
    expect(blocksOf(document)).toStrictEqual(blocksOf(alone));
    expect(notices).toStrictEqual([[], ["Someone else had decided the other way on a suggestion first, and that decision stands."]]);
  });
});

/** A document in which someone rejected other words, and that was restored to what it was before. */
const rejectedAndRestored = (): Kept => {
  const document = suggested(OTHER_WORDS);
  const open = proseModel.state(document);
  mergedInto(document, deciding(document, false));
  save(document, proseModel.restore(document, [open]));
  return document;
};

test("[PROSE-38] a decision on words that came back after another one is no contest", () => {
  const document = rejectedAndRestored();

  expect(mergedInto(document, deciding(document, true))?.notices).toStrictEqual([]);
  expect(readText(document)).toContain("We ship on Monday.");
});

test("[PROSE-48] an agent's decision that is more than one update can be is refused whole, and one on less is made", () => {
  const document = writtenAs(START);
  const lines = Array.from({ length: 40 }, (_each, at) => `Line ${String(at)}`);
  lines.forEach((markdown) => {
    save(document, worked(asking(document, { ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown } }], suggest: true })).change);
  });
  const before = readText(document);
  const [first] = [...before.matchAll(/<ins s="(\w+)"/gu)].map(([, id]) => id);
  const refused = refusalOf(asking(document, { ops: [{ op: "accept", suggestion: "all" }] }, 1000));

  expect(refused).toMatchObject({ error: "InvalidParams", code: "decision_too_large", message: expect.stringContaining("one suggestion at a time") as unknown });
  expect(readText(document)).toBe(before);
  save(document, worked(asking(document, { ops: [{ op: "accept", suggestion: first }] }, 1000)).change);
  expect(readText(document)).toContain("\nLine 0\n");
});

/** What someone suggests while they see nothing that others do, as their editor sends it. */
const suggestedApart = (document: Kept, [s, by, change]: [string, LiveAuthor, (edit: Transform) => Transform]): LiveBrought => ({
  by,
  update: doneBy(document, (text) => { writeEdit(text, proposed(change(new Transform(schema.node("doc", null, blocksIn(text)))), { by: { s, ...by }, random: counting() }).edit); }),
});

const cellsIn = (doc: Node): { node: Node; pos: number }[] => {
  const cells: { node: Node; pos: number }[] = [];
  doc.descendants((node, pos) => { cells.push(...[{ node, pos }].filter(() => node.type.name === "cell")); });
  return cells;
};

/** Merges the two cells of the last row, as an editor does: the words of the second go on the line of the first. */
const lastMerged = (edit: Transform): Transform => {
  const [left, right] = cellsIn(edit.doc).slice(-2);
  if (left === undefined || right === undefined) throw new Error("There are no two cells.");
  return edit.delete(right.pos, right.pos + right.node.nodeSize).insert(left.pos + left.node.nodeSize - 2, schema.text(right.node.textContent)).setNodeAttribute(left.pos, "colspan", 2);
};

const lastColumnDeleted = (edit: Transform): Transform =>
  cellsIn(edit.doc).filter((_cell, at) => at % 2 === 1).toReversed().reduce((all, { node, pos }) => all.delete(pos, pos + node.nodeSize), edit);

test("[PROSE-36] when one suggests to merge two cells while another suggests to delete the second, its words would go for both, and the copy of them comes for the first alone", () => {
  const document = writtenAs("| a | b |\n|---|---|\n| c | d |");
  const merge = suggestedApart(document, ["merge", { id: "v-ann", name: "Ann" }, lastMerged]);
  const remove = suggestedApart(document, ["remov", { id: "v-bob", name: "Bob" }, lastColumnDeleted]);
  const ends = [[merge, remove], [remove, merge]].map((updates) => {
    const store: Kept = { session: "store", parts: [...document.parts] };
    updates.forEach((update) => { mergedAs(store, update); });
    return cellsIn(schema.node("doc", null, blocksIn(docFrom(proseModel.state(store)).getText(TEXT)))).slice(-2).map(({ node }) => {
      const words = node.children.flatMap(({ children }) => children).filter(({ text }) => text === "d");
      return words.map((each) => coversIn(each).map(({ kind, fields }) => `${kind} ${String(fields.s)}`).toSorted((one, other) => one.localeCompare(other)));
    });
  });

  expect(ends).toStrictEqual([[[["ins merge"]], [["del merge", "del remov"]]], [[["ins merge"]], [["del merge", "del remov"]]]]);
});

/** Moves the first block after the others. */
const moving = (document: Kept): Uint8Array =>
  doneBy(document, (text) => {
    const edit = docOf(text);
    const block = edit.doc.child(0);
    writeEdit(text, edit.delete(0, block.nodeSize).insert(edit.doc.content.size, block));
  });

/** "one two" and "last", with Ann's suggestion of "2" for "two". */
const twoSuggested = (): Kept => {
  const document = writtenAs("one two\n\nlast");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, (edit) => edit.delete(5, 8).insert(5, schema.text("2"))]), by: ANN });
  return document;
};

/** The lines of a document once some updates are merged into it, in their order. */
const linesAfter = (document: Kept, updates: Uint8Array[]): string[] => {
  updates.forEach((update) => { mergedInto(document, update); });
  return linesOf(document);
};

test.each<[string, { accept: boolean; order: (decision: Uint8Array, move: Uint8Array) => Uint8Array[]; kept: string[] }]>([
  ["rejected before", { accept: false, order: (...both) => both, kept: ["last", "one two"] }],
  ["rejected after", { accept: false, order: (decision, move) => [move, decision], kept: ["last", "one two"] }],
  ["accepted before", { accept: true, order: (...both) => both, kept: ["last", "one 2"] }],
  ["accepted after", { accept: true, order: (decision, move) => [move, decision], kept: ["last", "one 2"] }],
])("[PROSE-38] a suggestion in a block that another person moves meanwhile is all decided when the decision is there %s the move", (_, { accept, order, kept }) => {
  const document = twoSuggested();
  expect(linesAfter(document, order(deciding(document, accept), moving(document)))).toStrictEqual(kept);
});

test("[PROSE-38] words that a restore brought back after a decision stay when another person moves their block", () => {
  const document = rejectedAndRestored();
  const before = linesOf(document);
  mergedInto(document, moving(document));

  expect(linesOf(document).toSorted()).toStrictEqual(before.toSorted());
});

test.each([[true, ["st", "one 2"]], [false, ["last", "one two"]]])("[PROSE-38] two suggestions in two blocks, one of which another person moves meanwhile, are both decided (accepted: %s)", (accept, kept) => {
  const document = twoSuggested();
  mergedAs(document, { update: suggesting(document, ["sugg2", ANN, (edit) => edit.delete(11, 13)]), by: ANN });
  expect(linesAfter(document, [moving(document), deciding(document, accept)])).toStrictEqual(kept);
});

/** The kinds of what a document says its letters do not have. */
const overKindsIn = (document: Kept): unknown[] => [...spansOf(docFrom(proseModel.state(document))).values()].filter((entry) => isObject(entry) && entry.over !== undefined).map((entry) => isObject(entry) && entry.kind);

test("[PROSE-34] [PROSE-38] a decision that takes away words with a thread says only of the suggestion that they go", () => {
  const document = writtenAs(START);
  save(document, worked(proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { thread: "t1", anchor: { find: "Friday" }, names: NAMES } })).change);
  save(document, worked(asking(document, { ops: [{ op: "delete", target: { find: " on Friday" } }], suggest: true })).change);
  mergedInto(document, deciding(document, true));

  expect(overKindsIn(document)).toStrictEqual(["del"]);
});

test.each([true, false])("[PROSE-38] two people who make one decision at once are told nothing (accepted: %s)", (accept) => {
  const document = suggested(OTHER_WORDS);
  const alone = suggested(OTHER_WORDS);
  mergedInto(alone, deciding(alone, accept));
  const notices = [deciding(document, accept), deciding(document, accept)].map((update) => mergedInto(document, update)?.notices);

  expect(notices).toStrictEqual([[], []]);
  expect(readText(document)).toBe(readText(alone));
});

/** What an editor sends when its person rejects every suggestion, and removes the last block in the same change. */
const rejectingAndRemoving = (document: Kept): Uint8Array =>
  doneBy(document, (text) => {
    const edit = docOf(text);
    decided(edit, { suggestion: "all", accept: false });
    const { size } = edit.doc.content;
    decisionWritten(text, [[edit.delete(size - edit.doc.child(edit.doc.childCount - 1).nodeSize, size)], {}]);
  });

test("[PROSE-38] what the second of two opposite decisions takes away comes back, and nothing else that its change removed", () => {
  const document = suggested(([first = ""]) => ({ op: "insert", at: { blocks: [first] }, side: "after", content: { markdown: "New line" } }));
  const updates = [deciding(document, true), rejectingAndRemoving(document)];
  const notices = updates.map((update) => mergedInto(document, update)?.notices);

  expect(notices[1]).toHaveLength(1);
  expect(readText(document)).toContain("New line");
  expect(readText(document)).not.toContain("| a | b |");
});

/** What an editor sends that says, of letters that a decision kept, that they go, and leaves them. */
const goneOfKept = (document: Kept): Uint8Array =>
  doneBy(document, (_, yjs) => {
    const entry = [...spansOf(yjs).values()].find((value) => isObject(value) && value.over === true);
    spansOf(yjs).set("gone", { ...(isObject(entry) && entry), over: "gone" });
  });

test("[PROSE-38] a decision that says words go which another one kept first is told, and they stay", () => {
  const document = suggested(OTHER_WORDS);
  mergedInto(document, deciding(document, true));
  const before = readText(document);

  expect(mergedInto(document, goneOfKept(document))?.notices).toStrictEqual(["Someone else had decided the other way on a suggestion first, and that decision stands."]);
  expect(readText(document)).toBe(before);
});

test("[PROSE-38] a settled contest leaves the document as it leaves any other: what is deleted later is not kept", () => {
  const document = suggested(OTHER_WORDS);
  [deciding(document, true), deciding(document, false)].forEach((update) => { mergedInto(document, update); });
  mergedInto(document, doneBy(document, (text) => {
    const edit = docOf(text);
    writeEdit(text, edit.delete(edit.doc.child(0).nodeSize, edit.doc.child(0).nodeSize + edit.doc.child(1).nodeSize));
  }));

  expect(new TextDecoder().decode(proseModel.state(document))).not.toContain("Old line");
});

test.each([["accept", false], ["reject", true]] as const)("[PROSE-38] an agent's decision to %s holds against a person's opposite one that comes after it", (op, accept) => {
  const document = suggested(MORE_WORDS);
  const person = deciding(document, accept);
  save(document, worked(asking(document, { ops: [{ op, suggestion: "all" }] })).change);

  expect(mergedInto(document, person)?.notices).toStrictEqual(["Someone else had decided the other way on a suggestion first, and that decision stands."]);
});

/** What an editor sends that moves the second of three blocks to the end and types "x" after its words. */
const movedLastAndTyped = (document: Kept): Uint8Array =>
  doneBy(document, (text) => {
    const edit = docOf(text);
    const [one, moved] = [edit.doc.child(0), edit.doc.child(1)];
    edit.delete(one.nodeSize, one.nodeSize + moved.nodeSize).insert(edit.doc.content.size, moved);
    writeEdit(text, edit.insert(edit.doc.content.size - 1, schema.text("x")));
  });

test("[PROSE-38] [PROSE-27] a rejection takes away a proposed block that someone moved meanwhile, and what they typed in it gets a named block of its own", () => {
  const document = suggested(([first = ""]) => ({ op: "insert", at: { blocks: [first] }, side: "after", content: { markdown: "New line" } }));
  const rejecting = deciding(document, false);
  mergedInto(document, movedLastAndTyped(document));

  expect(mergedInto(document, rejecting)?.notices).toStrictEqual(['Words that no block of text held were given a paragraph: "x"']);
  expect(blocksOf(document).slice(-1)).toStrictEqual(["x"]);
  expect(new Set(idsOf(document)).size).toBe(blocksOf(document).length);
});
