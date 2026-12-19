import { proseModel, spansOf } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { doneBy, editedIn, idsOf, type Kept, linesOf, mergedInto, save, writtenAs } from "./support/prose-live.ts";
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
