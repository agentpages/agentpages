import { expect, test } from "vitest";
import { ADVERTISED, call, committed, inTurn, put, type World } from "./support/store.ts";
import { openTab } from "./support/tab.ts";

/** A commit of alice's for each of these tasks, one after the other. */
const write = (target: World, ids: string[]): Promise<unknown> => inTurn(ids, (id) => call(target, committed(Number.parseInt(id, 16), [put(id)])));

/** Lets every commit so far but the last leave the log. */
const forget = async ({ driver, sweep }: World): Promise<void> => {
  driver.advance((ADVERTISED.limits.commitRetentionSeconds + 60) * 1000);
  await sweep(1000);
};

test("[STATE-21] a view that is seen gets each commit", async () => {
  const { target, told } = await openTab(true);
  await write(target, ["a", "b"]);
  await expect.poll(() => told).toStrictEqual([["reset"], ["apply", "a"], ["apply", "b"]]);
});

test("[HOST-8] [HOST-19] a view that was opened unseen has every commit it missed as soon as it is shown", async () => {
  const { target, told, show } = await openTab(false);
  await write(target, ["a", "b", "c"]);
  expect(told).toStrictEqual([["reset"]]);
  show(true);
  await expect.poll(() => told).toStrictEqual([["reset"], ["apply", "a"], ["apply", "b"], ["apply", "c"]]);
});

test("[HOST-8] [REL-16] a view that was unseen while commits left the log lists again as soon as it is shown", async () => {
  const { target, told, show } = await openTab(true);
  await write(target, ["a"]);
  await expect.poll(() => told).toStrictEqual([["reset"], ["apply", "a"]]);
  show(false);
  await write(target, ["b", "c"]);
  await forget(target);
  await write(target, ["d"]);
  show(true);
  await expect.poll(() => told).toStrictEqual([["reset"], ["apply", "a"], ["reset", "a", "b", "c", "d"]]);
});

test("[HOST-8] [STATE-20] a view that was unseen for longer than commits are kept lists again as soon as it is shown", async () => {
  const { target, told, show } = await openTab(true);
  show(false);
  await write(target, ["a", "b"]);
  await forget(target);
  show(true);
  await expect.poll(() => told).toStrictEqual([["reset"], ["reset", "a", "b"]]);
});
