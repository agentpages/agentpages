import { blocksIn, coversIn, sayRedone } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { commentIn } from "./support/body.ts";
import { add, type Desk, desksOf } from "./support/doc-desk.ts";
import type { LiveDoc } from "./support/live-doc.ts";
import { inTurn } from "./support/store.ts";

const TIMES = Array.from({ length: 40 }, (_each, at) => at);

/** A document of 200 letters, all on one thread, which its one person has open in a Store that takes few bytes at once. */
const commentedOn = async (): Promise<{ doc: LiveDoc<Desk>; body: Y.Text }> => {
  const doc = await desksOf({ viewers: [0], maxUpdateBytes: 700 });
  doc.people.forEach((person) => { add(person, ["a", "abcde".repeat(40)]); });
  const body = doc.people[0]?.opened.body;
  if (body === null || body === undefined) throw new Error("Nobody has the document.");
  commentIn(body, ["t1", 1, 201]);
  await doc.rest();
  return { doc, body };
};

/** How much of the document the Store has after the next save, and the words of it that no thread is on. */
const savedIn = async (doc: LiveDoc<Desk>): Promise<{ length: number; bare: string }> => {
  await doc.pass(260);
  const body = (await doc.stored()) ?? new Y.Text();
  const words = blocksIn(body).flatMap(({ children }) => children);
  return { length: body.length, bare: words.filter((each) => coversIn(each).length === 0).map(({ text }) => text).join("") };
};

test("[PROSE-49] what many undos bring back takes several saves, and after each the thread is on all that is back", async () => {
  const { doc, body } = await commentedOn();
  const history = new Y.UndoManager(body, { captureTimeout: 0, trackedOrigins: new Set([null]) });
  history.on("stack-item-popped", ({ stackItem }) => { sayRedone(body, { undone: stackItem, rest: [], most: Infinity }); });
  TIMES.forEach((at) => { body.delete(at * 2 + 1, 3); });
  await doc.rest();
  TIMES.forEach(() => { history.undo(); });
  const saves = await inTurn(Array.from({ length: 12 }), () => savedIn(doc));

  expect(saves.map(({ bare }) => bare)).toStrictEqual(saves.map(() => ""));
  expect(new Set(saves.map(({ length }) => length)).size).toBeGreaterThan(3);
  expect(saves.at(-1)?.length).toBe(201);
});
