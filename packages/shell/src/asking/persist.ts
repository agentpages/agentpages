import type { Answer } from "@agentpages/protocol";
import type { Live } from "./turns.js";

const RETRY_MS = 1000;

interface Persisting {
  ask: () => Promise<Answer>;
  live: Live;
  wait: (ms: number) => Promise<void>;
}

const retryWait = (answer: Answer): number | undefined =>
  answer.kind === "failure" && answer.failure.retryable ? RETRY_MS + (answer.failure.retryAfterMs ?? 0) : undefined;

/** Asks until the answer is not a retryable failure. Nothing once the turn is over. */
export const persist = async ({ ask, live, wait }: Persisting): Promise<Answer | undefined> => {
  const answer = await ask();
  if (!live()) return undefined;
  const ms = retryWait(answer);
  return ms === undefined ? answer : after(ms, { ask, live, wait });
};

const after = async (ms: number, asking: Persisting): Promise<Answer | undefined> => {
  await asking.wait(ms);
  return asking.live() ? persist(asking) : undefined;
};

/** `persist`, after the wait it has before it asks again. */
export const persistLater = (asking: Persisting): Promise<Answer | undefined> => after(RETRY_MS, asking);
