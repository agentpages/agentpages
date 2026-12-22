import { type MutantRunResult, MutantRunStatus } from "@stryker-mutator/api/test-runner";
import { fileOf, type Timed } from "./order.ts";

export const UNREACHED: MutantRunResult = { status: MutantRunStatus.Error, errorMessage: "Unfinished: the run stopped before this mutant." };

export interface Noticed {
  result: MutantRunResult;
  noticedBy?: string;
}

/** How to run one batch of tests of a mutant, and whether the run is out of time. */
export interface Trial {
  run: (batch: Timed[]) => Promise<MutantRunResult>;
  isOver: () => boolean;
}

/**
 * Runs the batches in order and stops at the first that notices the mutant. Out of time, it stops before the next batch with {@link UNREACHED}. With no batch, the mutant survives.
 * A file that cannot be loaded stops nothing: Stryker leaves such a mutant out of its score, so a test that fails is looked for in the other files.
 */
export const firstToNotice = async ([batch, ...rest]: Timed[][], trial: Trial): Promise<Noticed> => {
  if (batch === undefined) return { result: { status: MutantRunStatus.Survived, nrOfTests: 0 } };
  if (trial.isOver()) return { result: UNREACHED };
  const result = await trial.run(batch);
  if (result.status === MutantRunStatus.Killed) return { result, noticedBy: String(result.killedBy[0]) };
  if (result.status === MutantRunStatus.Timeout) return { result, noticedBy: `${fileOf(String(batch[0]?.id))}#` };
  if (rest.length === 0) return { result };
  const later = await firstToNotice(rest, trial);
  return later.result.status === MutantRunStatus.Survived ? { result } : later;
};
