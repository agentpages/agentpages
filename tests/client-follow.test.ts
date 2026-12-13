import { expect, test } from "vitest";
import { accepted, change, COMMIT, commitOf, COMMITS, COMMITTED, LIST, SILENT, SYNC_MS } from "./support/client.ts";
import { applied, committed, followed, following, recorder, thrownFor } from "./support/follow.ts";
import { uuid } from "./support/store.ts";

test("[STATE-22] a view applies the next commit, and ignores one it has applied, whether the host sent it once or twice", async () => {
  const made = await followed();
  await committed(made, { scope: "page", commit: commitOf(6, [change("a", 2)]) });
  await committed(made, { scope: "page", commit: commitOf(6, [change("a", 2)]) });
  await committed(made, { scope: "page", commit: commitOf(5, [change("a", 9)]) });
  await committed(made, { scope: "page", commit: commitOf(7, [change("b", 1)]), extra: true });

  expect(made.told).toStrictEqual([
    ["apply", 6, ["tasks/a@2"]],
    ["apply", 7, ["tasks/b@1"]],
  ]);
  expect(await made.host.unread()).toStrictEqual([]);
  expect(made.reported).toStrictEqual([]);
});

test("[STATE-22] a view that is sent a commit past a gap fetches the gap with commits, and applies each commit once, in order", async () => {
  const made = await followed();
  const { host, told } = made;
  await committed(made, { scope: "page", commit: commitOf(8) });
  const fetching = await host.next();
  await committed(made, { scope: "page", commit: commitOf(6) });
  await host.reply(fetching, { result: { commits: [commitOf(6), commitOf(7), commitOf(8)], seq: 8 } });
  await committed(made, { scope: "page", commit: commitOf(8) });

  expect(fetching.params).toStrictEqual({ scope: "page", since: 5 });
  expect(told).toStrictEqual([...applied(6, 7, 8), ["current", true]]);
  expect(await host.unread()).toStrictEqual([]);
});

test("[STATE-22] a gap noticed while commits is being fetched is fetched right after it, never at the same time", async () => {
  const made = await followed();
  const { host, told } = made;
  await committed(made, { scope: "page", commit: commitOf(7) });
  const first = await host.next();
  await committed(made, { scope: "page", commit: commitOf(9) });
  const meanwhile = await host.unread();
  await host.reply(first, { result: { commits: [commitOf(6), commitOf(7)], seq: 7 } });
  const second = await host.answer(COMMITS, { commits: [commitOf(8), commitOf(9)], seq: 9 });

  expect(meanwhile).toStrictEqual([]);
  expect(second.params).toStrictEqual({ scope: "page", since: 7 });
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([...applied(6, 7), ["current", true], ...applied(8, 9), ["current", true]]);
});

test("[PKG-7] a follower is told which commits this client made, whoever else's come before and after", async () => {
  const made = await followed();
  const commit = made.state.commit({ scope: "page", ops: [] });
  await committed(made, { scope: "page", commit: commitOf(6) });
  await made.host.answer(COMMIT, { commit: { ...commitOf(7), opId: uuid(1) } });
  await commit;
  await committed(made, { scope: "page", commit: commitOf(8) });

  expect(made.told).toStrictEqual([...applied(6), ["apply", 7, [], "own"], ...applied(8)]);
});

test("[STATE-22] a follower gets only changes of followed collections and of revisions it has not seen", async () => {
  const made = await followed();
  const gone = { collection: "tasks", id: "c", revision: 3, document: null };
  await committed(made, { scope: "page", commit: commitOf(6, [change("a", 1), change("b", 1), change("labels/x", 4), gone]) });
  await committed(made, { scope: "page", commit: commitOf(7, [change("b", 1), change("a", 2), change("c", 2)]) });

  expect(made.told).toStrictEqual([
    ["apply", 6, ["tasks/b@1", "tasks/c@3"]],
    ["apply", 7, ["tasks/a@2"]],
  ]);
});

test("[STATE-22] a commit of another scope, or one sent before the first list is in, is not applied", async () => {
  const made = await following();
  const { host, told } = made;
  const listing = await host.next();
  await committed(made, { scope: "page", commit: commitOf(1) });
  await host.reply(listing, { result: { documents: [], seq: 0 } });
  await host.answer(COMMITS, { commits: [], seq: 0 });
  await committed(made, { scope: "viewer", commit: commitOf(1) });

  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([["reset", []], ["current", true]]);
});

test("[STATE-22] a commit sent while the first commits is being fetched is applied", async () => {
  const made = await following();
  const { host, told } = made;
  await host.answer(LIST, { documents: [], seq: 3 });
  const fetching = await host.next();
  await committed(made, { scope: "page", commit: commitOf(4) });
  const during = [...(await host.unread()), ...told];
  await host.reply(fetching, { result: { commits: [commitOf(4)], seq: 4 } });

  expect(during).toStrictEqual([["reset", []], ...applied(4)]);
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([...during, ["current", true]]);
});

test("[STATE-22] a view applies its own commit as the host answers it, and not again when the host also sends it", async () => {
  const made = await followed();
  const { host, state, told } = made;
  void state.commit({ scope: "viewer", ops: [] });
  await host.answer(COMMIT, { commit: commitOf(6, [change("a", 2)]) });
  void state.commit({ scope: "page", ops: [] });
  await host.answer(COMMIT, { commit: commitOf(6, [change("a", 2)]) });
  const answered = [...(await host.unread()), ...told];
  await committed(made, { scope: "page", commit: commitOf(6, [change("a", 2)]) });

  expect(answered).toStrictEqual([["apply", 6, ["tasks/a@2"]]]);
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual(answered);
});

test("[PKG-7] a view ignores a notification it does not know, whatever it carries, and a commit that is not one", async () => {
  const made = await followed();
  await made.host.send({ jsonrpc: "2.0", method: "ui/notifications/tool-input", params: { scope: "page", commit: commitOf(6) } });
  await made.host.send({ jsonrpc: "2.0", method: COMMITTED, params: { scope: "page", commit: { seq: 6 } } });

  expect(await made.host.unread()).toStrictEqual([]);
  expect(made.told).toStrictEqual([]);
});

test("[STATE-22] a follower that throws is reported, and the view goes on applying, committing and syncing", async () => {
  const made = await following(recorder(true), SILENT);
  const { host, timers, state, told, reported } = made;
  await host.answer(LIST, { documents: [], seq: 5 });
  await host.answer(COMMITS, { commits: [commitOf(6), commitOf(7)], seq: 7 });
  const commits = [state.commit({ scope: "page", ops: [] }), state.commit({ scope: "page", ops: [] })];
  await host.answer(COMMIT, { commit: commitOf(8) });
  await host.answer(COMMIT, { commit: commitOf(9) });
  await committed(made, { scope: "page", commit: commitOf(10) });
  await host.unread();
  timers.advance(SYNC_MS);
  const syncing = await host.answer(COMMITS, { commits: [], seq: 10 });

  expect(await Promise.all(commits)).toStrictEqual(accepted(8, 9));
  expect(syncing.params).toStrictEqual({ scope: "page", since: 10 });
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([["reset", []], ...applied(6, 7), ["current", true], ...applied(8, 9, 10), ["current", true]]);
  expect(reported).toStrictEqual(thrownFor(told));
});
