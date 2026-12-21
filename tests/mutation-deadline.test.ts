import { type MutantRunResult, MutantRunStatus } from "@stryker-mutator/api/test-runner";
import { expect, test } from "vitest";
import { firstToNotice, UNREACHED } from "../scripts/mutation/notice.ts";

const SURVIVED: MutantRunResult = { status: MutantRunStatus.Survived, nrOfTests: 1 };

const batches = [[{ id: "a.test.ts#one", timeSpentMs: 1 }], [{ id: "b.test.ts#two", timeSpentMs: 1 }]];

test("a mutant whose run passes its deadline between batches is left unreached and runs no further batch", async () => {
  const ran: string[] = [];
  const run = ([first]: { id: string }[]): Promise<MutantRunResult> => {
    ran.push(String(first?.id));
    return Promise.resolve(SURVIVED);
  };
  const noticed = await firstToNotice(batches, { run, isOver: () => ran.length > 0 });
  expect([noticed, ran]).toStrictEqual([{ result: UNREACHED }, ["a.test.ts#one"]]);
});

test("a mutant within its deadline runs every batch until one notices it", async () => {
  const noticed = await firstToNotice(batches, { run: () => Promise.resolve(SURVIVED), isOver: () => false });
  expect(noticed).toStrictEqual({ result: SURVIVED });
});
