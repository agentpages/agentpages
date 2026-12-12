import { type Answer, retryWaitMs } from "@agentpages/protocol";

export interface Pacing {
  /** The wait after an answer, and the least wait after a failure. */
  intervalMs: number;
  /** The most that a failure adds to what the Store asks for. */
  maxBackoffMs: number;
  random: () => number;
}

/** Says after each answer how long to wait before asking again: longer with every failure in a row (HOST-10). */
export const createPace = ({ intervalMs, maxBackoffMs, random }: Pacing): ((answer: Answer) => number) => {
  const state = { failures: 0 };
  return (answer) => {
    if (answer.kind !== "failure" || !answer.failure.retryable) {
      state.failures = 0;
      return intervalMs;
    }
    const backoffMs = retryWaitMs({ attempt: state.failures }, random);
    state.failures += 1;
    return Math.max(intervalMs, (answer.failure.retryAfterMs ?? 0) + Math.min(backoffMs, maxBackoffMs));
  };
};
