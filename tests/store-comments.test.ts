import type { Answer } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { comment, heads, holdingChanges, REPLY, resolved, THREAD, threadOf, withThread } from "./support/comments.ts";
import { rowsOfDeleted, savedRows } from "./support/results.ts";
import { ADVERTISED, call, errorOf, failureOf, op, PAGE, saved, sharedPage, viewerId, type World } from "./support/store.ts";

interface Lost {
  /** What the reply answers and leaves in the storage when nothing goes wrong. */
  expected: { answer: Answer; effect: unknown };
  /** What the storage held before the reply. */
  before: unknown;
  lost: Answer;
  /** What the storage held when the reply was answered. */
  afterCrash: unknown;
  repeats: Answer[];
  /** What the storage holds in the end. */
  effect: unknown;
}

/** Sends the reply to a Store whose storage crashes at `point`, restarts the Store, and sends the reply twice more. */
const replyLostAt = async (point: "commit" | "committed"): Promise<Lost> => {
  const [undisturbed, { target }] = [await withThread(), await withThread()];
  const answer = await call(undisturbed.target, REPLY);
  const before = await saved(target.storage);
  target.failAt(point);
  const lost = await call(target, REPLY);
  const afterCrash = await saved(target.storage);
  target.restart();
  const repeats = [await call(target, REPLY), await call(target, REPLY)];
  return { expected: { answer, effect: await saved(undisturbed.target.storage) }, before, lost, afterCrash, repeats, effect: await saved(target.storage) };
};

test("[REL-7] comments_reply that fails at commit leaves no entry, count or op record, and its repeat is applied once", async () => {
  const { expected, before, lost, afterCrash, repeats, effect } = await replyLostAt("commit");

  expect(errorOf(lost)).toBe("Unavailable");
  expect(afterCrash).toStrictEqual(before);
  expect(repeats).toStrictEqual([expected.answer, expected.answer]);
  expect(effect).toStrictEqual(expected.effect);
  expect(effect).not.toStrictEqual(before);
});

test("[REL-2] comments_reply whose answer is lost at committed returns the same thread on retry", async () => {
  const { expected, lost, afterCrash, repeats, effect } = await replyLostAt("committed");

  expect(errorOf(lost)).toBe("Unavailable");
  expect(afterCrash).toStrictEqual(expected.effect);
  expect(repeats).toStrictEqual([expected.answer, expected.answer]);
  expect(effect).toStrictEqual(expected.effect);
  expect(threadOf(expected.answer).entries.map((entry) => entry.body)).toStrictEqual(["First", "Second"]);
});

test("[HOST-6] the author of an entry is the viewer under the id they have on the page, and nobody for an agent", async () => {
  const { target, url } = await withThread();
  await call(target, REPLY);
  const answered = await comment(target, { operation: "comments_reply", subject: "carol", name: "Carol", input: { opId: op(5), url, threadId: THREAD, body: "Third" } });

  expect(threadOf(answered).entries.map((entry) => entry.author)).toStrictEqual([
    { id: viewerId({ subject: "bob", pageId: PAGE }) },
    null,
    { id: viewerId({ subject: "carol", pageId: PAGE }), name: "Carol" },
  ]);
});

test("[HOST-9] pages_heads answers while a reply to a thread of the page is in progress, with the heads from before it", async () => {
  const { target, url } = await withThread();
  const release = holdingChanges(target);
  const replying = call(target, REPLY);
  const during = await heads(target, url);
  release();
  const replied = await replying;

  expect(replied.kind).toBe("result");
  expect(target.logs.slice(-2).map((record) => [record.method, record.pageId])).toStrictEqual([["pages_heads", PAGE], ["comments_reply", PAGE]]);
  expect([during, await heads(target, url)]).toStrictEqual([
    { kind: "result", result: { version: 1, seq: 0, comments: 1 } },
    { kind: "result", result: { version: 1, seq: 0, comments: 2 } },
  ]);
});

test("[PAGES-14] pages_delete leaves nothing of the threads of a page but the record that the page is gone", async () => {
  const { target } = await withThread();
  await call(target, REPLY).then(() => call(target, resolved(5)));
  await call(target, ["pages_delete", { opId: op(11), pageId: PAGE }]);

  expect(await savedRows(target.storage)).toStrictEqual(rowsOfDeleted({ pageId: PAGE, opId: op(11) }));
});

test("[REL-2] what the Store remembers of a start, a reply and a resolve does not hold the entries: each body is saved once", async () => {
  const { target } = await withThread();
  await call(target, REPLY).then(() => call(target, resolved(5)));
  const text = JSON.stringify(await saved(target.storage));
  const repeated = threadOf(await call(target, REPLY));

  expect([text.split("First").length, text.split("Second").length]).toStrictEqual([2, 2]);
  expect([repeated.status, repeated.entries.map((entry) => entry.body)]).toStrictEqual(["open", ["First", "Second"]]);
});

/** A host operation of bob's on the page at `url`. */
const bob = (target: World, url: string) => (operation: string, input: Record<string, unknown>): Promise<Answer> =>
  comment(target, { operation, subject: "bob", input: { url, ...input } });

/** The ids of the threads a `comments_list` of an agent answers. */
const idsListed = async (target: World, input: object): Promise<unknown> => {
  const answer = await call(target, ["comments_list", { pageId: PAGE, ...input }]);
  return answer.kind === "result" && answer.result;
};

test("[COMMENTS-17] an anchor with a quote is refused, and so is any anchor on a Store that keeps no documents", async () => {
  const withState = await sharedPage();
  const both = await bob(withState.target, withState.url)("comments_start", { opId: THREAD, body: "Note", quote: "hello", anchor: { find: "hello" } });
  const withoutState = await sharedPage({ config: { capability: { limits: ADVERTISED.limits } } });
  const noDocs = await bob(withoutState.target, withoutState.url)("comments_start", { opId: THREAD, body: "Note", anchor: { find: "hello" } });

  expect(failureOf(both)).toMatchObject({ error: "InvalidParams", message: "A comment has a quote or an anchor, not both: the anchor quotes its words." });
  expect(failureOf(noDocs)).toMatchObject({ error: "InvalidParams", message: "This Store keeps no documents." });
});

test("[REL-2] [COMMENTS-19] a repeated start that was sent to the agent is sent, as it was, after the agent answered", async () => {
  const { target, url } = await sharedPage();
  const start = (): Promise<Answer> => bob(target, url)("comments_start", { opId: THREAD, body: "First", to: "agent" });
  await start();
  const answered = threadOf(await call(target, REPLY));
  const recalled = threadOf(await start());

  expect(answered.to).toBeUndefined();
  expect([recalled.to, recalled.entries.map(({ body }) => body)]).toStrictEqual(["agent", ["First"]]);
});

test("[COMMENTS-19] a reply of a viewer without `to` leaves a sent thread sent, and an unsent one unsent", async () => {
  const { target, url } = await sharedPage();
  const as = bob(target, url);
  await as("comments_start", { opId: op(3), body: "Sent", to: "agent" });
  const kept = threadOf(await as("comments_reply", { opId: op(4), threadId: op(3), body: "More" }));
  await as("comments_start", { opId: op(5), body: "Local" });
  const local = threadOf(await as("comments_reply", { opId: op(6), threadId: op(5), body: "More" }));

  expect([kept.to, local.to]).toStrictEqual(["agent", undefined]);
});

test("[COMMENTS-9] [COMMENTS-21] a reaction to an entry the thread lacks is not found, and each emoji of an entry is toggled alone", async () => {
  const { target, url } = await withThread();
  await call(target, REPLY);
  const react = (opNumber: number, [entryId, emoji]: [string, string]): Promise<Answer> => bob(target, url)("comments_react", { opId: op(opNumber), threadId: THREAD, entryId, emoji });
  const missing = await react(5, [op(99), "👍"]);
  await react(6, [op(4), "👍"]);
  await react(7, [op(4), "🎉"]);
  const after = threadOf(await react(8, [op(4), "🎉"]));

  expect(failureOf(missing)).toMatchObject({ error: "NotFound", message: "The thread has no entry with this entryId." });
  expect(after.entries.map(({ reactions }) => reactions)).toStrictEqual([undefined, [{ emoji: "👍", by: [{ id: viewerId({ subject: "bob", pageId: PAGE }) }] }]]);
});

test("[COMMENTS-20] `to` and `status` together are refused, as `since` and `status` are", async () => {
  const { target } = await withThread();
  const refused = await call(target, ["comments_list", { pageId: PAGE, status: "open", to: "agent" }]);

  expect(failureOf(refused)).toMatchObject({ error: "InvalidParams", message: "`status` lists threads by when they started; `to` and `since` by when they changed. Send one or the other." });
});

/** Seven changes of a thread. */
const TOGGLES = [3, 4, 5, 6, 7, 8, 9].map((opNumber): [string, number] => [opNumber % 2 === 0 ? "comments_reopen" : "comments_resolve", opNumber + 10]);

test("[COMMENTS-20] threads listed since a seq are in the order of their last change, past ten changes, each once", async () => {
  const { target, url } = await sharedPage();
  const as = bob(target, url);
  await as("comments_start", { opId: op(1), body: "Later", to: "agent" });
  await as("comments_start", { opId: op(2), body: "Sooner" });
  await TOGGLES.reduce<Promise<unknown>>((done, [operation, opNumber]) => done.then(() => as(operation, { opId: op(opNumber), threadId: op(2) })), Promise.resolve());
  await as("comments_reply", { opId: op(30), threadId: op(1), body: "Last", to: "agent" });

  expect(await idsListed(target, { since: 0 })).toMatchObject({ threads: [{ id: op(2), seq: 9 }, { id: op(1), seq: 10 }], seq: 10 });
  expect(await idsListed(target, { to: "agent" })).toMatchObject({ threads: [{ id: op(1) }] });
  expect(await idsListed(target, { since: 0 })).not.toMatchObject({ threads: [{}, {}, {}] });
});
