import { expect, test } from "vitest";
import { ADVERTISED, call, committed, inTurn, put, type World } from "./support/store.ts";
import { openTab, rest } from "./support/tab.ts";

/** A commit of alice's for each of these tasks, one after the other. */
const write = (target: World, ids: string[]): Promise<unknown> => inTurn(ids, (id) => call(target, committed(Number.parseInt(id, 16), [put(id)])));

/** Lets every commit so far leave the log. */
const forget = async ({ driver, sweep }: World): Promise<void> => {
  driver.advance((ADVERTISED.limits.commitRetentionSeconds + 60) * 1000);
  await sweep(1000);
};

test("[STATE-21] a view that is seen gets each commit", async () => {
  const { target, told } = await openTab(true);
  await write(target, ["a", "b"]);
  await rest();
  expect(told).toStrictEqual([["reset"], ["apply", "a"], ["apply", "b"]]);
});

test("[HOST-8] [HOST-19] a view that was opened unseen has every commit it missed as soon as it is shown", async () => {
  const { target, told, show } = await openTab(false);
  await write(target, ["a", "b", "c"]);
  await rest();
  const before = [...told];
  await show(true);
  expect(before).toStrictEqual([["reset"]]);
  expect(told).toStrictEqual([["reset"], ["apply", "a"], ["apply", "b"], ["apply", "c"]]);
});

test("[HOST-8] [REL-16] a view that was unseen while commits left the log lists again as soon as it is shown", async () => {
  const { target, told, show } = await openTab(true);
  await write(target, ["a"]);
  await rest();
  await show(false);
  await write(target, ["b", "c"]);
  await forget(target);
  await write(target, ["d"]);
  await show(true);
  expect(told).toStrictEqual([["reset"], ["apply", "a"], ["reset", "a", "b", "c", "d"]]);
});

test("[HOST-8] [REL-16] a view whose missed commits all left the log lists again at the next commit", async () => {
  const { target, told, show } = await openTab(true);
  await show(false);
  await write(target, ["a", "b"]);
  await forget(target);
  await show(true);
  const before = [...told];
  await write(target, ["c"]);
  await rest();
  expect(before).toStrictEqual([["reset"]]);
  expect(told).toStrictEqual([["reset"], ["reset", "a", "b", "c"]]);
});
