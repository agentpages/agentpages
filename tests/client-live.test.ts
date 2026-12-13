import { expect, test } from "vitest";
import { AT_REST, commitOf, COMMITS, COMMITTED, failed, LIST, rest, SYNC_MS, withState } from "./support/client.ts";
import { applied, committed, followed, recorder, TASKS } from "./support/follow.ts";

test("[REL-15] a view whose host sends each commit asks for none once it is current", async () => {
  const made = await followed();
  made.timers.advance(SYNC_MS * 3);

  expect(await rest(made)).toStrictEqual(AT_REST);
  expect(made.told).toStrictEqual([]);
});

test("[REL-15] a view whose host sends each commit asks again syncIntervalMs after a call that failed, until one succeeds", async () => {
  const made = await followed();
  const { host, timers, told } = made;
  await committed(made, { scope: "page", commit: commitOf(7) });
  await host.refuse(COMMITS, failed("Forbidden"));
  timers.advance(SYNC_MS - 1);
  const early = await host.unread();
  timers.advance(1);
  await host.refuse(COMMITS, failed("Forbidden"));
  timers.advance(SYNC_MS);
  await host.answer(COMMITS, { commits: [commitOf(6), commitOf(7)], seq: 7 });
  const after = await host.unread();
  timers.advance(SYNC_MS * 3);

  expect(after).toStrictEqual([]);
  expect(early).toStrictEqual([]);
  expect(await host.unread()).toStrictEqual([]);
  expect(told).toStrictEqual([["current", false], ["current", false], ...applied(6, 7), ["current", true]]);
});

test("[REL-15] a follower that cancels when it is told it is current, with another sync due, leaves nothing behind", async () => {
  const made = await withState();
  const { host, state } = made;
  const cancel = { now: (): void => {} };
  const { follower, told } = recorder();
  cancel.now = state.follow(TASKS, { ...follower, current: () => { cancel.now(); } });
  await host.answer(LIST, { documents: [], seq: 5 });
  const fetching = await host.next();
  await host.send({ jsonrpc: "2.0", method: COMMITTED, params: { scope: "page", commit: commitOf(8) } });
  await host.reply(fetching, { result: { commits: [], seq: 5 } });

  expect(await rest(made)).toStrictEqual(AT_REST);
  expect(told).toStrictEqual([["reset", []]]);
});
