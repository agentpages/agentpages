import { blocksIn, proseModel, runsIn, schema, settled, spansOf } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import { writeEdit } from "./support/body.ts";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { NAMES } from "./support/prose.ts";
import { byEditor, clientIn, docFrom, doneBy, editedIn, idsOf, type Kept, linesOf, markerOf, mergedInto, readText, refusalOf, save, worked, writtenAs, MAX_UPDATE_BYTES } from "./support/prose-live.ts";

const ANN = { id: "v-ann", name: "Ann" };

const BOB = { id: "v-bob", name: "Bob" };

const commentedOn = (document: Kept, [thread, anchor]: [string, unknown]): unknown => {
  const { change, answer } = worked(proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { thread, anchor, names: NAMES } }));
  save(document, change);
  return answer;
};

const threadsOf = (document: Kept): unknown => worked({ ok: true, value: proseModel.anchors(document, NAMES) });

const suggestedIn = (document: Kept, op: DocOp): string => {
  const { change, answer } = worked(proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { ops: [op], suggest: true, names: NAMES } }));
  save(document, change);
  return /suggestion (\w+)/u.exec(JSON.stringify(answer))?.[1] ?? "none";
};

test("[PROSE-35] what is written in the words of a thread is part of it, and what is written beside them is not", () => {
  const document = writtenAs("one two three");
  commentedOn(document, ["t1", { find: "two" }]);
  for (const [find, side] of [["one ", "after"], ["tw", "after"], ["o three", "before"]] as const) editedIn(document, { op: "insert", at: { find }, side, content: { text: "x" } });
  editedIn(document, { op: "insert", at: { find: " three" }, side: "before", content: { text: "y" } });

  expect(linesOf(document)).toStrictEqual(['one x<comment thread="t1">twxxo</comment>y three']);
});

test("[PROSE-35] a thread is on its words when others who do not know of it type around and in them", () => {
  const document = writtenAs("one two three");

  expect(commentedOn(document, ["t1", { find: "two" }])).toStrictEqual({ quote: "two" });
  [7, 5, 4].map((at) => doneBy(document, (text) => { text.insert(at, "x"); })).forEach((update) => { mergedInto(document, update); });
  expect(linesOf(document)).toStrictEqual(['one x<comment thread="t1">t</comment>x<comment thread="t1">wo</comment>x three']);
  expect(threadsOf(document)).toStrictEqual({ t1: "two" });
});

test("[PROSE-35] two threads on words they share do not disturb each other", () => {
  const document = writtenAs("one two three");
  commentedOn(document, ["t1", { find: "one two" }]);
  commentedOn(document, ["t2", { find: "two three" }]);
  editedIn(document, { op: "delete", target: { find: "one " } });

  expect(threadsOf(document)).toStrictEqual({ t1: "two", t2: "two three" });
});

test("[PROSE-35] a thread stays on its words through a move, a split, a join, a Markdown rewrite, and words that come back", () => {
  const document = writtenAs("one two three\n\nlast");
  commentedOn(document, ["t1", { find: "two" }]);
  const [first = "", last = ""] = idsOf(document);
  const before = proseModel.state(document);
  editedIn(document, { op: "move", target: { blocks: [first] }, at: { blocks: [last] }, side: "after" });
  editedIn(document, { op: "split", target: { find: "one " } });

  expect(threadsOf(document)).toStrictEqual({ t1: "two" });
  editedIn(document, { op: "join", target: { blocks: idsOf(document).slice(1) } });
  editedIn(document, { op: "replace", target: { find: "one two three" }, content: { markdown: "**one** two, then three" } });
  expect(threadsOf(document)).toStrictEqual({ t1: "two" });
  editedIn(document, { op: "delete", target: { find: "two" }, detach: ["t1"] });
  expect(threadsOf(document)).toStrictEqual({});
  save(document, proseModel.restore(document, [before]));
  expect(threadsOf(document)).toStrictEqual({ t1: "two" });
});

const threadsAfter = (change: (document: Kept) => (text: Y.Text) => void): unknown => {
  const document = writtenAs("one\n\ntwo three");
  const [first = "", second = ""] = idsOf(document);
  const update = doneBy(document, change(document));
  commentedOn(document, ["t1", { blocks: [first] }]);
  commentedOn(document, ["t2", { blocks: [second] }]);
  mergedInto(document, update);
  return threadsOf(document);
};

test("[PROSE-41] a thread on a block stays on it when someone who does not know of it splits it, or joins it to the one before", () => {
  const split = threadsAfter(() => (text) => { text.insertEmbed(7, markerOf({ ...runsIn(text)[1]?.marker?.toJSON() })); });
  const joined = threadsAfter((document) => (text) => {
    text.delete(3, 1);
    runsIn(text)[0]?.marker?.set("id", idsOf(document)[0]);
  });

  expect([split, joined]).toStrictEqual([{ t1: "one", t2: "two" }, { t1: "onetwo three", t2: "onetwo three" }]);
});

/** Begins a thread on a block, and then restores an earlier version. */
const restoredWith = (document: Kept, [id, before]: [string, Uint8Array]): void => {
  commentedOn(document, ["t1", { blocks: [id] }]);
  save(document, proseModel.restore(document, [before]));
};

const copyMarked = (text: Y.Text, [at, more]: [number, { id?: string }]): void => { text.insertEmbed(at, markerOf({ ...runsIn(text)[0]?.marker?.toJSON(), ...more })); };

test("[PROSE-41] a thread that began later stays on its block when a restore brings back another marker of it", () => {
  const document = writtenAs("one\n\ntwo\n\nthree");
  const [id = "", , last = ""] = idsOf(document);
  const before = proseModel.state(document);
  mergedInto(document, doneBy(document, (text) => {
    copyMarked(text, [4, {}]);
    text.delete(3, 1);
  }));
  editedIn(document, { op: "move", target: { blocks: [id] }, at: { blocks: [last] }, side: "after" });
  restoredWith(document, [id, before]);

  expect(threadsOf(document)).toStrictEqual({ t1: "one" });
});

test("[PROSE-41] a thread stays on its block when a restore brings back the block that had its marker before", () => {
  const document = writtenAs("one\n\ntwo");
  const ids = idsOf(document);
  commentedOn(document, ["t1", { blocks: [ids[1]] }]);
  const before = proseModel.state(document);
  mergedInto(document, doneBy(document, (text) => { text.delete(4, 4); runsIn(text)[0]?.marker?.set("id", ids[1]); }));
  save(document, proseModel.restore(document, [before]));

  expect([idsOf(document), threadsOf(document)]).toStrictEqual([ids, { t1: "two" }]);
});

test("[PROSE-41] a thread that began later stays on its block when a restore makes it one of another type", () => {
  const document = writtenAs("---\n\nlast");
  const [id = ""] = idsOf(document);
  const before = proseModel.state(document);
  mergedInto(document, doneBy(document, (text) => {
    text.delete(0, 1);
    copyMarked(text, [0, { id }]);
  }));
  restoredWith(document, [id, before]);
  expect(proseModel.anchors(document, NAMES)).toHaveProperty("t1");
});

test("[PROSE-35] a thread that began after the version that is restored stays on its words", () => {
  const document = writtenAs("one two three");
  const before = proseModel.state(document);
  commentedOn(document, ["t1", { find: "two" }]);
  editedIn(document, { op: "delete", target: { find: " three" } });
  save(document, proseModel.restore(document, [before]));

  expect(linesOf(document)).toStrictEqual(['one <comment thread="t1">two</comment> three']);
});

test("[PROSE-19] [PROSE-35] words of a cell that are put in again before they go keep their thread, and stand once when others write them again too", () => {
  const document = writtenAs("| a | one |\n|---|---|\n| b | c |");
  commentedOn(document, ["t1", { find: "one" }]);
  const before = proseModel.state(document);
  const update = doneBy(document, (text) => {
    const edit = new Transform(schema.node("doc", null, blocksIn(text)));
    const cell = edit.doc.child(0).child(0).child(1);
    const words = cell.child(0);
    const at = 2 + edit.doc.child(0).child(0).child(0).nodeSize;
    writeEdit(text, edit.insert(at + cell.nodeSize, cell).insert(at + 1 + words.nodeSize, schema.node("textblock")).delete(at + 1, at + 1 + words.nodeSize));
  });
  editedIn(document, { op: "delete", target: { root: true }, force: true, detach: ["t1"] });
  save(document, proseModel.restore(document, [before]));
  mergedInto(document, update);

  expect(readText(document).match(/one/gu)).toStrictEqual(["one"]);
  expect(threadsOf(document)).toStrictEqual({ t1: "one" });
});

test("[PROSE-35] an agent that would take a thread's last words is refused, unless it says that the thread may go", () => {
  const document = writtenAs("one two three");
  commentedOn(document, ["t1", { find: "two" }]);
  const gone = { op: "delete", target: { find: "two " } };

  expect(refusalOf(proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { ops: [gone], names: NAMES } }))).toMatchObject({ code: "anchors_affected" });
  expect(refusalOf(proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { ops: [{ ...gone, detach: ["t1"] }], names: NAMES } }))).toBe("done");
});

test("[PROSE-35] [PROSE-38] accepting what removes a thread's last words detaches it", () => {
  const document = writtenAs("one two three");
  commentedOn(document, ["t1", { find: "two" }]);
  const suggestion = suggestedIn(document, { op: "delete", target: { find: "two " } });

  expect(threadsOf(document)).toStrictEqual({ t1: "two" });
  editedIn(document, { op: "accept", suggestion });
  expect(threadsOf(document)).toStrictEqual({});
});

test("[PROSE-35] what an agent writes in the place of all the words of a thread is not on it, and in the place of some between others is", () => {
  const document = writtenAs("one two three four");
  commentedOn(document, ["t1", { find: "two three four" }]);
  editedIn(document, { op: "replace", target: { find: "three" }, content: { text: "3" } });
  expect(threadsOf(document)).toStrictEqual({ t1: "two 3 four" });
  const all = { op: "replace", target: { find: "two 3 four" }, content: { markdown: "**else**" } };

  expect(refusalOf(proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { ops: [all], names: NAMES } }))).toMatchObject({ code: "anchors_affected" });
  editedIn(document, { ...all, detach: ["t1"] });
  expect(threadsOf(document)).toStrictEqual({});
});

test("[PROSE-41] a thread can be on a cell or on a block, moves with it, and goes when it goes", () => {
  const document = writtenAs("| a | b |\n|---|---|\n| c | d |\n\nlast");
  const [table = "", last = ""] = idsOf(document);

  expect(commentedOn(document, ["t1", { blocks: [table], row: 2, col: 2 }])).toStrictEqual({ quote: "d" });
  expect(commentedOn(document, ["t2", { blocks: [last] }])).toStrictEqual({ quote: "last" });
  editedIn(document, { op: "insert", at: { blocks: [table], col: 1 }, side: "before", content: { markdown: "x" } });
  editedIn(document, { op: "replace", target: { blocks: [table], row: 2, col: 3 }, content: { text: "e" }, force: true });
  expect(readText(document)).toContain("(row 2 col 3: comment=t1)");
  expect(threadsOf(document)).toStrictEqual({ t1: "e", t2: "last" });
  expect(refusalOf(proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { ops: [{ op: "delete", target: { blocks: [table], row: 2 }, force: true }], names: NAMES } }))).toMatchObject({ code: "anchors_affected" });
});

test("[PROSE-41] a thread on a block is on one block when people split it and join it at once", () => {
  const document = writtenAs("one two\n\nlast");
  commentedOn(document, ["t1", { blocks: idsOf(document).slice(0, 1) }]);
  const updates = [(edit: Transform) => edit.join(9), (edit: Transform) => edit.split(5).setNodeAttribute(6, "id", "after")].map((act) =>
    doneBy(document, (text) => {
      const edit = act(new Transform(schema.node("doc", null, blocksIn(text))));
      settled(edit);
      writeEdit(text, edit);
    }),
  );
  const ends = [updates, updates.toReversed()].map((order) => {
    const store: Kept = { session: "store", parts: [...document.parts] };
    order.forEach((update) => { mergedInto(store, update); });
    return [...readText(store).matchAll(/.*(comment=.*)\n(.*)/gu)].map(([, thread, words]) => [thread, words]);
  });

  expect(ends).toStrictEqual([[["comment=t1", "one"]], [["comment=t1", "one"]]]);
});

test("[PROSE-41] a thread on a block goes to what is written in its place, of another type too", () => {
  const document = writtenAs("---\n\nlast");
  const [line = ""] = idsOf(document);
  commentedOn(document, ["t1", { blocks: [line] }]);
  editedIn(document, { op: "replace", target: { blocks: [line] }, content: { markdown: "one" }, force: true });

  expect(threadsOf(document)).toStrictEqual({ t1: "one" });
});

test("[PROSE-41] [PROSE-25] a cell that stands twice after a merge stays once, with the threads of both", () => {
  const document = writtenAs("| a | b |\n|---|---|\n| c | d |");
  const twin = doneBy(document, (text, yjs) => {
    const [column] = runsIn(text).flatMap(({ marker }): unknown[] => [marker?.get("column")].filter((name) => name !== undefined));
    const clock = Y.getState(yjs.store, yjs.clientID);
    text.insertEmbed(2, markerOf({ type: "cell", column }));
    text.insertEmbed(3, markerOf({ type: "textblock", id: "twin1" }));
    spansOf(yjs).set("twin", { kind: "comment", thread: "t1", runs: `${String(yjs.clientID)}.${String(clock)}.1` });
  });
  commentedOn(document, ["t2", { blocks: idsOf(document).slice(0, 1), row: 1, col: 1 }]);
  mergedInto(document, twin);

  expect(threadsOf(document)).toStrictEqual({ t1: "a", t2: "a" });
});

test("[PROSE-36] what others type in words that are proposed is no part of the suggestion", () => {
  const document = writtenAs("one three");
  const id = suggestedIn(document, { op: "insert", at: { find: "one " }, side: "after", content: { text: "two " } });
  mergedInto(document, doneBy(document, (text) => { text.insert(5, "x"); }));
  editedIn(document, { op: "reject", suggestion: id });

  expect(linesOf(document)).toStrictEqual(["one xthree"]);
});

test.each<["accept" | "reject", "accept" | "reject", string[]]>([
  ["accept", "accept", ["one 2 three"]],
  ["reject", "reject", ["one two three"]],
])("[PROSE-38] when one says %s while another says %s, the document ends the same whoever comes first", (...[first, second, expected]) => {
  const document = writtenAs("one two three");
  const id = suggestedIn(document, { op: "replace", target: { find: "two" }, content: { text: "2" } });
  const ends = [[first, second], [second, first]].map((order) => {
    const store: Kept = { session: "store", parts: [...document.parts] };
    const updates = order.map((op, at) => {
      const copy: Kept = { session: "copy", parts: [...document.parts] };
      save(copy, worked(proseModel.edit(copy, { by: BOB, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { ops: [{ op, suggestion: id }], names: NAMES } })).change);
      const update = Y.encodeStateAsUpdate(docFrom(proseModel.state(copy)), Y.encodeStateVector(docFrom(proseModel.state(document))));
      return byEditor(update, [clientIn(copy, document), 70 + at]);
    });
    updates.forEach((update) => { mergedInto(store, update); });
    return linesOf(store).map((line) => line.replaceAll(/ +/gu, " "));
  });

  expect(ends).toStrictEqual([expected, expected]);
});

test("[PROSE-34] [PROSE-38] a decision holds over what the author goes on to propose in the same suggestion meanwhile", () => {
  const document = writtenAs("one two");
  const id = suggestedIn(document, { op: "insert", at: { find: "one " }, side: "after", content: { text: "new " } });
  const copy: Kept = { session: "copy", parts: [...document.parts] };
  editedIn(document, { op: "accept", suggestion: id });
  mergedInto(copy, doneBy(copy, (text) => { text.insert(text.length - 1, "!"); }));
  mergedInto(document, proseModel.state(copy));

  expect(linesOf(document)).toStrictEqual(["one new two!"]);
});
