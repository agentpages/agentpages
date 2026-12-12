import { type Answer, retryWaitMs } from "@agentpages/protocol";

/** How long a host lets pass between two requests for the heads when there is nothing new (HOST-18). */
const SPACING_MS = 1000;

export interface Pacing {
  /** The most that a failure adds to what the Store asks for. */
  maxBackoffMs: number;
  random: () => number;
}

/** Says after an answer that brought nothing new how long to wait before asking again: longer with every failure in a row (HOST-10). `tookMs` is how long the answer took. */
export const createPace = ({ maxBackoffMs, random }: Pacing): ((answer: Answer, tookMs: number) => number) => {
  const state = { failures: 0 };
  return (answer, tookMs) => {
    if (answer.kind !== "failure" || !answer.failure.retryable) {
      state.failures = 0;
      return Math.max(0, SPACING_MS - tookMs);
    }
    const backoffMs = retryWaitMs({ attempt: state.failures }, random);
    state.failures += 1;
    return Math.max(SPACING_MS, (answer.failure.retryAfterMs ?? 0) + Math.min(backoffMs, maxBackoffMs));
  };
};
