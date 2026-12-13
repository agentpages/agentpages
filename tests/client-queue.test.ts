import type { Op } from "@agentpages/protocol";
import { UI_TEARDOWN } from "@agentpages/protocol";
import { expect, test } from "vitest";
import {
  accepted,
  CLOSED,
  AT_REST,
  COMMIT,
  commitOf,
  exhaust,
  failed,
  NOT_SENT,
  rateLimited,
  restAfterEnd,
  RETENTION_MS,
  starve,
  stateOf,
  SYNC_MS,
  type WithState,
  withState,
} from "./support/client.ts";
import { settle } from "./support/host.ts";
import { uuid } from "./support/store.ts";

const put = (id: string): Op[] => [{ op: "put", collection: "tasks", id, data: {} }];

const keepIn = (counts: number[]) => (unsent: number): void => {
  counts.push(unsent);
};

const FORBIDDEN = {
  ok: false,
  fault: { kind: "failure", failure: { error: "Forbidden", requestId: "host-request", message: "Forbidden.", retryable: false } },
};

const refuseAll = (made: WithState): Promise<unknown> => exhaust(made, COMMIT);

test("[REL-18] commits are sent one at a time, in the order the page made them, each under its own opId", async () => {
  const made = await withState();
  const { host, state } = made;
  const first = state.commit({ scope: "page", ops: put("a") });
  const second = state.commit({ scope: "viewer", ops: put("b") });
  const firstSent = await host.next();
  const alone = await host.unread();
  await host.reply(firstSent, { result: { commit: commitOf(4), extra: true } });
  const secondSent = await host.answer(COMMIT, { commit: commitOf(1) });
  const third = state.commit({ scope: "page", ops: [] });
  const thirdSent = await host.answer(COMMIT, { commit: commitOf(5) });

  expect(firstSent.params).toStrictEqual({ scope: "page", opId: uuid(1), ops: put("a") });
  expect(alone).toStrictEqual([]);
  expect(secondSent.params).toStrictEqual({ scope: "viewer", opId: uuid(2), ops: put("b") });
  expect(thirdSent.params).toStrictEqual({ scope: "page", opId: uuid(3), ops: [] });
  expect(await Promise.all([first, second, third])).toStrictEqual(accepted(4, 1, 5));
});

test.each<[string, (made: WithState) => Promise<unknown>]>([
  ["is never answered", (made) => starve(made, COMMIT)],
  ["gets a retryable error every time", refuseAll],
])("[REL-19] a commit that %s through its attempts stays first, and is tried again at the next syncIntervalMs", async (_what, run) => {
  const made = await withState();
  const { host, timers, state } = made;
  const first = state.commit({ scope: "page", ops: put("a") });
  const second = state.commit({ scope: "page", ops: put("b") });
  await run(made);
  const during = await stateOf(made, first);
  timers.advance(SYNC_MS - 1);
  const early = await host.unread();
  timers.advance(1);
  const again = await host.answer(COMMIT, { commit: commitOf(1) });
  await host.answer(COMMIT, { commit: commitOf(2) });

  expect(during).toBe("pending");
  expect(early).toStrictEqual([]);
  expect(again.params).toStrictEqual({ scope: "page", opId: uuid(1), ops: put("a") });
  expect(await Promise.all([first, second])).toStrictEqual(accepted(1, 2));
});

test("[REL-20] a commit that fails for good is reported with its error and every commit behind it as not sent, and none of them is sent", async () => {
  const { host, timers, state } = await withState();
  const commits = ["a", "b", "c"].map((id) => state.commit({ scope: "page", ops: put(id) }));
  await host.refuse(COMMIT, failed("Forbidden"));
  const outcomes = await Promise.all(commits);
  const silence = await host.unread();
  const next = state.commit({ scope: "page", ops: put("d") });
  const sent = await host.answer(COMMIT, { commit: commitOf(1) });

  expect(outcomes).toStrictEqual([FORBIDDEN, NOT_SENT, NOT_SENT]);
  expect(silence).toStrictEqual([]);
  expect(timers.waiting()).toBe(0);
  expect(sent.params).toStrictEqual({ scope: "page", opId: uuid(4), ops: put("d") });
  expect(await next).toStrictEqual({ ok: true, value: commitOf(1) });
});

test("[REL-20] a commit whose answer is not of the protocol fails for good", async () => {
  const { host, state } = await withState();
  const commits = ["a", "b"].map((id) => state.commit({ scope: "page", ops: put(id) }));
  await host.answer(COMMIT, { commit: { seq: "one" } });

  expect(await Promise.all(commits)).toStrictEqual([{ ok: false, fault: { kind: "malformed" } }, NOT_SENT]);
  expect(await host.unread()).toStrictEqual([]);
});

test("[REL-21] the page is told how many commits are unsent, now and on every change, until it stops watching", async () => {
  const { host, state } = await withState();
  const counts: number[] = [];
  const late: number[] = [];
  const stop = state.watchUnsent(keepIn(counts));
  const commits = ["a", "b", "c", "d"].map((id) => state.commit({ scope: "page", ops: put(id) }));
  await host.answer(COMMIT, { commit: commitOf(1) });
  await host.unread();
  state.watchUnsent(keepIn(late));
  await host.refuse(COMMIT, failed("Conflict"));
  await Promise.all(commits);
  stop();
  void state.commit({ scope: "page", ops: put("e") });

  expect(counts).toStrictEqual([0, 1, 2, 3, 4, 3, 0]);
  expect(late).toStrictEqual([3, 0, 1]);
});

test.each<[string, { run: (made: WithState) => Promise<unknown>; isAnswered: boolean }]>([
  ["Unavailable", { run: ({ host }) => host.refuse(COMMIT, failed("Unavailable")), isAnswered: false }],
  ["no answer in time", { run: async ({ host, timers }) => { await host.next(); timers.advance(1000); }, isAnswered: false }],
  ["RateLimited", { run: ({ host }) => host.refuse(COMMIT, rateLimited(0)), isAnswered: true }],
])("[REL-21] after %s the page is told whether a commit got no answer, until one is answered", async (_what, { run, isAnswered }) => {
  const made = await withState();
  const { host, state, timers } = made;
  const told: boolean[] = [];
  state.watchUnsent((_unsent, answered) => { told.push(answered); });
  const commit = state.commit({ scope: "page", ops: put("a") });
  await run(made);
  await settle();
  const before = told.at(-1);
  timers.advance(60_000);
  await host.answer(COMMIT, { commit: commitOf(1) });
  await commit;

  expect([told.slice(0, 2), before, told.at(-1)]).toStrictEqual([[true, true], isAnswered, true]);
});

test("[REL-21] a listener that throws is reported, and commits are queued, sent and settled as before", async () => {
  const { host, state, reported } = await withState();
  const counts: number[] = [];
  state.watchUnsent((unsent) => {
    counts.push(unsent);
    throw new Error(`unsent ${String(unsent)}`);
  });
  const commits = ["a", "b"].map((id) => state.commit({ scope: "page", ops: put(id) }));
  await host.answer(COMMIT, { commit: commitOf(1) });
  await host.answer(COMMIT, { commit: commitOf(2) });

  expect(await Promise.all(commits)).toStrictEqual(accepted(1, 2));
  expect(counts).toStrictEqual([0, 1, 2, 1, 0]);
  expect(reported).toStrictEqual(counts.map((unsent) => new Error(`unsent ${String(unsent)}`)));
});

test("[REL-34] a commit first sent more than opRetentionSeconds ago is reported as expired, with every commit behind it as not sent", async () => {
  const made = await withState();
  const { host, timers, clock, state } = made;
  const first = state.commit({ scope: "page", ops: put("a") });
  const second = state.commit({ scope: "page", ops: put("b") });
  await refuseAll(made);
  clock.advance(RETENTION_MS);
  timers.advance(SYNC_MS);
  await refuseAll(made);
  clock.advance(1);
  timers.advance(SYNC_MS);

  expect(await Promise.all([first, second])).toStrictEqual([{ ok: false, fault: { kind: "expired" } }, NOT_SENT]);
  expect(await host.unread()).toStrictEqual([]);
  expect(timers.waiting()).toBe(0);
});

test("[REL-5] a commit's time runs from when it was first sent, not from when the page made it", async () => {
  const { host, clock, state } = await withState();
  void state.commit({ scope: "page", ops: put("a") });
  const second = state.commit({ scope: "page", ops: put("b") });
  const first = await host.next();
  clock.advance(RETENTION_MS + 1);
  await host.reply(first, { result: { commit: commitOf(1) } });
  await host.answer(COMMIT, { commit: commitOf(2) });

  expect(await second).toStrictEqual({ ok: true, value: commitOf(2) });
});

test.each<[string, (made: WithState) => Promise<unknown>]>([
  ["being sent", ({ host }) => host.next()],
  ["waiting for the next syncIntervalMs", refuseAll],
])("[EXT-8] when the view is torn down with a commit %s, every unsent commit is reported as closed", async (_what, run) => {
  const made = await withState();
  const { host, state } = made;
  const counts: number[] = [];
  const commits = ["a", "b"].map((id) => state.commit({ scope: "page", ops: put(id) }));
  await run(made);
  state.watchUnsent(keepIn(counts));
  await host.ask(UI_TEARDOWN, { reason: "closed" });
  const after = await state.commit({ scope: "page", ops: put("c") });

  expect(await Promise.all(commits)).toStrictEqual([CLOSED, CLOSED]);
  expect(after).toStrictEqual(CLOSED);
  expect(counts).toStrictEqual([2, 0, 1, 0]);
  expect(await restAfterEnd(made)).toStrictEqual(AT_REST);
});
