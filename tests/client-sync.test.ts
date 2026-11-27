import { UI_TEARDOWN } from "@agentpages/protocol";
import { expect, test } from "vitest";
import {
  applied,
  AT_REST,
  change,
  commitOf,
  COMMITS,
  committed,
  doc,
  failed,
  followed,
  LIST,
  recorder,
  restAfterEnd,
  starve,
  SYNC_MS,
  TASKS,
  withState,
} from "./support/client.ts";
import type { Heard } from "./support/fake-host.ts";

const paramsOf = (requests: Heard[]): unknown[] => requests.map((request) => request.params);

test("[REL-14] a view lists every page of every followed collection, then follows from the smallest seq any list returned", async () => {
  const { host, state } = await withState();
  const { follower, told } = recorder();
  state.follow({ scope: "viewer", collections: ["tasks", "labels"] }, follower);
  const lists = [
    await host.answer(LIST, { documents: [doc("a", 1)], seq: 7, nextCursor: "next" }),
    await host.answer(LIST, { documents: [doc("labels/x", 3)], seq: 9 }),
    await host.answer(LIST, { documents: [doc("b", 2)], seq: 6 }),
  ];
  const commits = await host.next();
  const before = [...told];
  await host.reply(commits, { result: { commits: [], seq: 6 } });

  expect(paramsOf(lists)).toStrictEqual([
    { scope: "viewer", collection: "tasks" },
    { scope: "viewer", collection: "labels" },
    { scope: "viewer", collection: "tasks", cursor: "next" },
  ]);
  expect(before).toStrictEqual([["reset", ["tasks/a@1", "tasks/b@2", "labels/x@3"]]]);
  expect(commits.params).toStrictEqual({ scope: "viewer", since: 6 });
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([...before, ["current", true]]);
});

test("[REL-15] a view calls commits every syncIntervalMs, until none is left", async () => {
  const { host, timers, told } = await followed();
  timers.advance(SYNC_MS - 1);
  const early = await host.unread();
  timers.advance(1);
  const first = await host.answer(COMMITS, { commits: [commitOf(6), commitOf(7)], seq: 8 });
  const second = await host.answer(COMMITS, { commits: [commitOf(8)], seq: 8 });
  const idle = await host.unread();
  timers.advance(SYNC_MS);
  const third = await host.answer(COMMITS, { commits: [], seq: 8 });

  expect(early).toStrictEqual([]);
  expect(idle).toStrictEqual([]);
  expect(paramsOf([first, second, third])).toStrictEqual([
    { scope: "page", since: 5 },
    { scope: "page", since: 7 },
    { scope: "page", since: 8 },
  ]);
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([...applied(6, 7, 8), ["current", true], ["current", true]]);
  expect(timers.waiting()).toBe(1);
});

test.each<[string, unknown]>([
  ["no commit though it says there are more", { commits: [], seq: 9 }],
  ["only commits past a gap", { commits: [commitOf(8)], seq: 9 }],
  ["commits up to a seq it has passed", { commits: [commitOf(6)], seq: 5 }],
])("[REL-15] a view does not ask again in the same sync when commits returns %s", async (_what, result) => {
  const { host, timers } = await followed();
  timers.advance(SYNC_MS);
  await host.answer(COMMITS, result);

  expect(await host.unread()).toStrictEqual([]);
});

test("[REL-15] after an interruption a view shows its state as not current until commits next succeeds", async () => {
  const { host, timers, told } = await followed();
  timers.advance(SYNC_MS);
  await host.refuse(COMMITS, failed("Forbidden"));
  const interrupted = [...(await host.unread()), ...told];
  timers.advance(SYNC_MS);
  await host.answer(COMMITS, { commits: [commitOf(6)], seq: 6 });

  expect(interrupted).toStrictEqual([["current", false]]);
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([["current", false], ...applied(6), ["current", true]]);
});

test("[REL-15] a view whose commits is never answered shows its state as not current", async () => {
  const made = await followed();
  made.timers.advance(SYNC_MS);
  await starve(made, COMMITS);
  await made.host.unread();

  expect(made.told).toStrictEqual([["current", false]]);
});

test("[REL-15] a view whose first list fails is not current, and lists again at the next syncIntervalMs", async () => {
  const { host, timers, state } = await withState();
  const { follower, told } = recorder();
  state.follow({ scope: "page", collections: ["tasks", "labels"] }, follower);
  await host.answer(LIST, { documents: [doc("a", 1)], seq: 5, nextCursor: "next" });
  await host.answer(LIST, { documents: [], seq: 5 });
  await host.refuse(LIST, failed("Forbidden"));
  const failedOnce = [...(await host.unread()), ...told];
  timers.advance(SYNC_MS);
  await host.refuse(LIST, failed("Forbidden"));
  await host.answer(LIST, { documents: [], seq: 5 });

  expect(failedOnce).toStrictEqual([["current", false]]);
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([["current", false], ["current", false]]);
});

test("[REL-16] on ResyncRequired a view lists again, replaces its copy and follows from the new seq", async () => {
  const made = await followed();
  const { host, timers, told } = made;
  timers.advance(SYNC_MS);
  await host.refuse(COMMITS, failed("ResyncRequired"));
  const listing = await host.next();
  await committed(made, { scope: "page", commit: commitOf(6) });
  await host.reply(listing, { result: { documents: [doc("b", 4)], seq: 40 } });
  const commits = await host.answer(COMMITS, { commits: [commitOf(41, [change("b", 4), change("a", 1)])], seq: 41 });

  expect(listing.params).toStrictEqual({ scope: "page", collection: "tasks" });
  expect(commits.params).toStrictEqual({ scope: "page", since: 40 });
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([["reset", ["tasks/b@4"]], ["apply", 41, ["tasks/a@1"]], ["current", true]]);
});

test("[REL-16] a view told to resync twice in one sync is not current, and lists again at the next syncIntervalMs", async () => {
  const { host, timers, told } = await followed();
  timers.advance(SYNC_MS);
  await host.refuse(COMMITS, failed("ResyncRequired"));
  await host.answer(LIST, { documents: [], seq: 40 });
  await host.refuse(COMMITS, failed("ResyncRequired"));
  const silence = await host.unread();
  timers.advance(SYNC_MS);
  await host.answer(LIST, { documents: [], seq: 50 });
  const commits = await host.answer(COMMITS, { commits: [], seq: 50 });

  expect(silence).toStrictEqual([]);
  expect(commits.params).toStrictEqual({ scope: "page", since: 50 });
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([["reset", []], ["current", false], ["reset", []], ["current", true]]);
});

test("a follower that was cancelled is told nothing more, and its sync stops", async () => {
  const made = await followed();
  const { host, timers, told, stop, state } = made;
  const other = recorder();
  state.follow(TASKS, other.follower);
  await host.answer(LIST, { documents: [], seq: 5 });
  await host.answer(COMMITS, { commits: [], seq: 5 });
  await committed(made, { scope: "page", commit: commitOf(7) });
  stop();
  await host.answer(COMMITS, { commits: [commitOf(6), commitOf(7)], seq: 7 });
  await host.answer(COMMITS, { commits: [commitOf(6), commitOf(7)], seq: 7 });
  await committed(made, { scope: "page", commit: commitOf(9) });
  const fetching = await host.unread();
  await host.answer(COMMITS, { commits: [commitOf(8), commitOf(9)], seq: 9 });
  await host.unread();
  timers.advance(SYNC_MS);

  expect(paramsOf(fetching)).toStrictEqual([{ scope: "page", since: 7 }]);
  expect(told).toStrictEqual([]);
  expect(other.told).toStrictEqual([["reset", []], ["current", true], ...applied(6, 7), ["current", true], ...applied(8, 9), ["current", true]]);
  expect(paramsOf(await host.unread())).toStrictEqual([{ scope: "page", since: 9 }]);
  expect(timers.waiting()).toBe(2);
});

test("[EXT-8] a view that is torn down stops following", async () => {
  const made = await followed();
  await made.host.ask(UI_TEARDOWN, { reason: "closed" });

  expect(await restAfterEnd(made)).toStrictEqual(AT_REST);
  expect(made.told).toStrictEqual([]);
});
