import { proseModel, spansOf, TEXT, threadsHeld, yjsOf } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { writeEdit } from "./support/body.ts";
import { asking, docFrom, doneBy, editedIn, idsOf, type Kept, linesOf, mergedInto, personAt, readText, refusalOf, save, worked, writtenAs } from "./support/prose-live.ts";
import { docOf } from "./support/suggested.ts";
import { runAt } from "./support/runs.ts";
import { commentedOn, threadsOf } from "./support/threads.ts";

/** A document in which the markers of its first two blocks both have a thread, as when two people split and join at once. */
const twiceHoused = (): Kept => {
  const document = writtenAs("one\n\ntwo\n\nlast");
  commentedOn(document, ["t1", { blocks: idsOf(document).slice(0, 1) }]);
  mergedInto(document, doneBy(document, (text, yjs) => {
    const runs = [3, 7].map((at) => Y.createRelativePositionFromTypeIndex(text, at).item ?? Y.createID(0, 0)).map(({ client, clock }) => `${String(client)}.${String(clock)}.1`);
    spansOf(yjs).set("twice", { kind: "comment", thread: "t1", runs: runs.join(" ") });
  }));
  return document;
};

test("[PROSE-34] [PROSE-35] of two markers with one thread the first has it, and when an agent detaches it with that block, the other has it no more", () => {
  const document = twiceHoused();
  expect(threadsOf(document)).toStrictEqual({ t1: "one" });
  editedIn(document, { op: "delete", target: { blocks: idsOf(document).slice(0, 1) }, detach: ["t1"], force: true });

  expect(threadsOf(document)).toStrictEqual({});
});

/** What a person sends that says some spans of the last five letters of a text. */
const spannedLast = (document: Kept, entries: Record<string, object>): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const { client, clock } = Y.createRelativePositionFromTypeIndex(text, text.length - 6).item ?? Y.createID(0, 0);
    for (const [key, entry] of Object.entries(entries)) spansOf(yjs).set(key, { ...entry, runs: `${String(client)}.${String(clock)}.5` });
  });

test("[PROSE-35] a restore leaves on the words that stay the threads that began later, and no other span they have since", () => {
  const document = writtenAs("hello world");
  commentedOn(document, ["tOld", { find: "hello" }]);
  const before = proseModel.state(document);
  mergedInto(document, spannedLast(document, { later: { kind: "comment", thread: "tNew" }, grown: { kind: "comment", thread: "tOld" }, linked: { kind: "link", href: "https://a.io" } }));
  save(document, proseModel.restore(document, [before]));

  expect(linesOf(document)).toStrictEqual(['<comment thread="tOld">hello</comment> <comment thread="tNew">world</comment>']);
});

/** A table with a thread on its second cell, a block after it with a thread and a suggestion, and its text. */
const housedTable = (): { text: Y.Text; read: () => string } => {
  const document = writtenAs("| a | b |\n|---|---|\n| c | d |\n\nlast");
  const [table, last] = idsOf(document);
  commentedOn(document, ["t1", { blocks: [table], row: 1, col: 2 }]);
  commentedOn(document, ["t2", { blocks: [last] }]);
  save(document, worked(asking(document, { ops: [{ op: "set", target: { blocks: [last] }, kind: "heading" }], suggest: true })).change);
  const text = docFrom(proseModel.state(document)).getText(TEXT);
  return { text, read: () => readText({ session: "copy", parts: [Y.encodeStateAsUpdate(yjsOf(text))] }, "outline") };
};

test("[PROSE-34] [PROSE-41] an undo that takes what said the threads of a cell and a block leaves them there, and nothing else that it took", () => {
  const { text, read } = housedTable();
  const before = read();
  threadsHeld(text, () => { spansOf(yjsOf(text)).clear(); });

  expect(before).toMatch(/row 1 col 2: comment=t1\).*comment=t2 set=/su);
  expect(read()).toMatch(/row 1 col 2: comment=t1\).*comment=t2 last$/su);
});

test("[PROSE-34] an undo that leaves the threads of blocks where they were writes nothing of them", () => {
  const { text } = housedTable();
  const updates: Uint8Array[] = [];
  yjsOf(text).on("update", (update: Uint8Array) => { updates.push(update); });

  expect(threadsHeld(text, () => "undone")).toBe("undone");
  expect(updates).toStrictEqual([]);
});

/** The id and the hash of the first block of a document, as an agent reads them. */
const firstRead = (document: Kept): string[] => /^@(\w+) (\w+)/mu.exec(readText(document).split("\n").slice(1).join("\n"))?.slice(1) ?? [];

test("[PROSE-9] a hash that an agent read holds after someone comments on words of the block", () => {
  const document = writtenAs("one two\n\nlast");
  const [id, hash] = firstRead(document);
  commentedOn(document, ["t1", { find: "two" }]);

  expect(refusalOf(asking(document, { ops: [{ op: "delete", target: { blocks: [id] }, ifHash: hash, detach: ["t1"] }] }))).toBe("done");
});

test("[PROSE-34] [PROSE-35] of two markers with one thread, when someone splits the block of the first, the second has it no more", () => {
  const document = twiceHoused();
  const person = personAt(document);
  writeEdit(person.text, docOf(person.text).split(2));
  person.save();
  const [first = "", second = ""] = idsOf(document);

  expect(refusalOf(asking(document, { ops: [{ op: "delete", target: { blocks: [first, second] }, force: true }] }))).toMatchObject({ code: "anchors_affected" });
});

test("[PROSE-34] [PROSE-35] of two markers with one thread, when someone removes the block of the first, the second has it no more", () => {
  const document = twiceHoused();
  const person = personAt(document);
  writeEdit(person.text, docOf(person.text).delete(0, 5));
  person.save();

  expect(threadsOf(document)).toStrictEqual({});
});

test("[PROSE-41] a restore puts a thread back on the block it was on then, though it is on another now", () => {
  const document = writtenAs("one\n\ntwo");
  commentedOn(document, ["t1", { blocks: idsOf(document).slice(0, 1) }]);
  const before = proseModel.state(document);
  mergedInto(document, doneBy(document, (text, yjs) => {
    spansOf(yjs).clear();
    spansOf(yjs).set("moved", { kind: "comment", thread: "t1", runs: runAt(text, 7) });
  }));
  const moved = threadsOf(document);
  save(document, proseModel.restore(document, [before]));

  expect([moved, threadsOf(document)]).toStrictEqual([{ t1: "two" }, { t1: "one" }]);
});
