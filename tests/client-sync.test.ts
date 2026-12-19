import { UI_TEARDOWN } from "@agentpages/protocol";
import { expect, test } from "vitest";
import {
  AT_REST,
  change,
  commitOf,
  COMMITS,
  doc,
  failed,
  LIST,
  CLOSED,
  rest,
  restAfterEnd,
  SILENT,
  starve,
  SYNC_MS,
  withState,
} from "./support/client.ts";
import type { Heard } from "./support/fake-host.ts";
import { applied, committed, type Followed, followed, following, recorder, TASKS } from "./support/follow.ts";

const paramsOf = (requests: Heard[]): unknown[] => requests.map((request) => request.params);

test("[REL-14] a view lists every page of every followed collection, then follows from the smallest seq any list returned", async () => {
  const { host, state } = await withState();
  const { follower, told } = recorder();
  const from: number[] = [];
  state.follow({ scope: "viewer", collections: ["tasks", "labels"] }, {
    ...follower,
    reset: (documents, seq) => {
      from.push(seq);
      follower.reset(documents, seq);
    },
  });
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
  expect([from, commits.params]).toStrictEqual([[6], { scope: "viewer", since: 6 }]);
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([...before, ["current", true]]);
});

test("[REL-15] a view whose host sends no commits calls commits every syncIntervalMs, until none is left", async () => {
  const { host, timers, told } = await followed(SILENT);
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

test.each<[string, { result: unknown; current: boolean }]>([
  ["no commit though its seq is ahead: it is not current", { result: { commits: [], seq: 9 }, current: false }],
  ["only commits past a gap: it is not current", { result: { commits: [commitOf(8)], seq: 9 }, current: false }],
  ["commits up to a seq it has passed: it is current", { result: { commits: [commitOf(6)], seq: 5 }, current: true }],
])("[REL-15] a view does not ask again in the same sync when commits returns %s", async (_what, { result, current }) => {
  const { host, timers, told } = await followed(SILENT);
  timers.advance(SYNC_MS);
  await host.answer(COMMITS, result);

  expect(await host.unread()).toStrictEqual([]);
  expect(told.at(-1)).toStrictEqual(["current", current]);
});

test("[REL-15] after an interruption a view shows its state as not current until commits next succeeds", async () => {
  const { host, timers, told } = await followed(SILENT);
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
  const made = await followed(SILENT);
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
  const made = await followed(SILENT);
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
  const { host, timers, told } = await followed(SILENT);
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

test("[PKG-7] a follower that was cancelled is told nothing more and fetches nothing more, and another goes on", async () => {
  const made = await followed(SILENT);
  const { host, timers, told, stop, state } = made;
  const other = recorder();
  state.follow(TASKS, other.follower);
  await host.answer(LIST, { documents: [], seq: 5 });
  await host.answer(COMMITS, { commits: [], seq: 5 });
  stop();
  await committed(made, { scope: "page", commit: commitOf(7) });
  const fetching = await host.unread();
  await host.answer(COMMITS, { commits: [commitOf(6), commitOf(7)], seq: 7 });
  await host.unread();
  timers.advance(SYNC_MS);

  expect(paramsOf(fetching)).toStrictEqual([{ scope: "page", since: 5 }]);
  expect(told).toStrictEqual([]);
  expect(other.told).toStrictEqual([["reset", []], ["current", true], ...applied(6, 7), ["current", true]]);
  expect(paramsOf(await host.unread())).toStrictEqual([{ scope: "page", since: 7 }]);
  expect(timers.waiting()).toBe(2);
});

const MORE = { documents: [doc("a", 1)], seq: 5, nextCursor: "next" };

const LISTED = [["reset", []]];

/** Cancels the follower while its next request is unanswered, then answers that request. */
const cancelBefore = async ({ host, stop }: Followed, answer: object): Promise<void> => {
  const request = await host.next();
  stop();
  await host.reply(request, answer);
};

/** Each lets a follower get somewhere in a sync, cancels it there, and returns what it was told by then. */
const CANCELLED: [string, (made: Followed) => Promise<unknown[]>][] = [
  [
    "its first list",
    async (made) => {
      await cancelBefore(made, { result: MORE });
      return [];
    },
  ],
  [
    "a list that fails",
    async (made) => {
      await cancelBefore(made, { error: failed("Unavailable") });
      return [];
    },
  ],
  [
    "the wait before a list is sent again",
    async ({ host, stop }) => {
      await host.refuse(LIST, failed("Unavailable"));
      await host.unread();
      stop();
      return [];
    },
  ],
  [
    "a catch-up",
    async (made) => {
      await made.host.answer(LIST, { documents: [], seq: 5 });
      await cancelBefore(made, { result: { commits: [commitOf(6)], seq: 9 } });
      return LISTED;
    },
  ],
  [
    "a catch-up that ends in a resync",
    async (made) => {
      await made.host.answer(LIST, { documents: [], seq: 5 });
      await cancelBefore(made, { error: failed("ResyncRequired") });
      return LISTED;
    },
  ],
];

test.each(CANCELLED)("[PKG-7] a follower cancelled during %s sends nothing more, arms no timer and is told nothing more", async (_what, run) => {
  const made = await following();
  const told = await run(made);
  const cancelled = await rest(made);
  made.timers.advance(SYNC_MS * 2);

  expect([cancelled, await rest(made)]).toStrictEqual([AT_REST, AT_REST]);
  expect(made.told).toStrictEqual(told);
});

test("[EXT-8] a view that is torn down tells each follower once that it is not current, and stops following", async () => {
  const made = await followed();
  const other = recorder();
  made.state.follow(TASKS, other.follower);
  await made.host.next();
  await made.host.ask(UI_TEARDOWN, { reason: "closed" });

  expect(await restAfterEnd(made)).toStrictEqual(AT_REST);
  expect([made.told, other.told]).toStrictEqual([[["current", false]], [["current", false]]]);
});

test("[EXT-8] after the view is torn down, a new follower is told once that it is not current, and nothing is sent or armed", async () => {
  const made = await followed();
  await made.host.ask(UI_TEARDOWN, { reason: "closed" });
  const late = recorder();
  const stops = [made.stop, made.state.follow(TASKS, late.follower)];
  stops.forEach((stop) => {
    stop();
  });
  const read = await made.state.get({ scope: "page", collection: "tasks", id: "a" });

  expect(read).toStrictEqual(CLOSED);
  expect(await restAfterEnd(made)).toStrictEqual(AT_REST);
  expect(late.told).toStrictEqual([["current", false]]);
});
