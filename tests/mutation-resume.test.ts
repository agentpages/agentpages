import { type MutantRunResult, MutantRunStatus } from "@stryker-mutator/api/test-runner";
import { expect, test } from "vitest";
import { type Outcome, type Passed, passedOn, settled, unreachedOf } from "../scripts/mutation/memory.ts";
import { firstToNotice } from "../scripts/mutation/notice.ts";
import { batchName, notPassed } from "../scripts/mutation/order.ts";

const one = [{ id: "a.test.ts#one", timeSpentMs: 1 }];
const two = [
  { id: "b.test.ts#two", timeSpentMs: 1 },
  { id: "b.test.ts#three", timeSpentMs: 1 },
];
const four = [{ id: "c.test.ts#four", timeSpentMs: 1 }];

const here = { source: "packages/x/src/a.ts", mutant: "N", at: "3:4", commit: "c1" };

const passing = (batch: string, ms = 1): Passed => ({ ...here, ms, run: "r1", passed: batch });

test("a mutant that a run stopped before deciding goes on with the batches it did not pass, though the batches come in another order", () => {
  const passed = new Set([batchName(one), batchName(two.toReversed())]);
  expect(notPassed([four, two, one], passed)).toStrictEqual([four]);
});

test("a batch that passed is known by all its tests, so a batch of only some of them still runs", () => {
  expect(notPassed([two.slice(1)], new Set([batchName(two)]))).toStrictEqual([two.slice(1)]);
});

test("a batch that a mutant passed counts not for its twin, a mutant of the same name at another place", () => {
  const twin: Passed = { ...passing("b.test.ts#h"), at: "9:2" };
  expect(passedOn([twin, passing("a.test.ts#h")], here)).toStrictEqual(new Set(["a.test.ts#h"]));
});

test("a run that stopped early keeps the decision of a twin whose name another mutant only passed batches under", () => {
  const twin: Outcome = { source: here.source, mutant: "N", at: "9:2", ms: 5, noticedBy: "x.test.ts#kills" };
  expect(unreachedOf([twin], [passing("a.test.ts#h")])).toStrictEqual([twin]);
});

test("a batch passed on another commit runs again", () => {
  expect(passedOn([{ ...passing("a.test.ts#h"), commit: "c0" }], here)).toStrictEqual(new Set());
});

test("a decided mutant takes the time of the batches it passed in earlier runs, each counted once though a retried runner passed it twice", () => {
  const decision: Outcome = { source: here.source, mutant: "N", at: "3:4", ms: 10, run: "r2", noticedBy: "c.test.ts#four" };
  expect(settled([passing("a.test.ts#h", 25), passing("a.test.ts#h", 25), passing("b.test.ts#h", 5), decision])).toStrictEqual([{ ...decision, ms: 40 }]);
});

test("a mutant with every batch passed survives without running a test", async () => {
  const ran: unknown[] = [];
  const run = (batch: unknown): Promise<MutantRunResult> => {
    ran.push(batch);
    return Promise.resolve({ status: MutantRunStatus.Killed, killedBy: ["x"], failureMessage: "", nrOfTests: 1 });
  };
  expect([await firstToNotice([], { run, isOver: () => false }), ran]).toStrictEqual([{ result: { status: MutantRunStatus.Survived, nrOfTests: 0 } }, []]);
});
