import { expect, test } from "vitest";
import { batchName, notPassed } from "../scripts/mutation/order.ts";

const one = [{ id: "a.test.ts#one", timeSpentMs: 1 }];
const two = [
  { id: "b.test.ts#two", timeSpentMs: 1 },
  { id: "b.test.ts#three", timeSpentMs: 1 },
];
const four = [{ id: "c.test.ts#four", timeSpentMs: 1 }];

test("a mutant that a run stopped before deciding goes on with the batches it did not pass, though the batches come in another order", () => {
  const passed = new Set([batchName(one), batchName(two.toReversed())]);
  expect(notPassed([four, two, one], passed)).toStrictEqual([four]);
});

test("a batch that passed is known by all its tests, so a batch of only some of them still runs", () => {
  expect(notPassed([two.slice(1)], new Set([batchName(two)]))).toStrictEqual([two.slice(1)]);
});
