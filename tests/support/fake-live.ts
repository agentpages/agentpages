import type { LiveHandle, LiveFollower, CallResult, State } from "@agentpages/client";
import type { Commit } from "@agentpages/protocol";

/** What the editor asked the Store to merge, and how the Store answered. */
export interface Sent {
  update: Uint8Array;
  answer: (outcome: CallResult<Commit>) => Promise<void>;
}

/** A live document whose Store is the test. */
export interface FakeLive {
  state: State;
  sent: Sent[];
  followers: LiveFollower[];
  /** How many of them were stopped. */
  stopped: () => number;
  /** Says whether the saves are answered, to whoever watches it. */
  answering: (answered: boolean) => void;
  /** How many watch that. */
  watching: () => number;
}

const refuse = (): Promise<never> => Promise.reject(new Error("An editor reads no history."));

const refusing = (): never => {
  throw new Error("An editor only uses its live document.");
};

const LIMITS = { maxDocumentBytes: 1024, maxLiveBytes: 1_000_000, maxOpsPerCommit: 10, liveChanges: true, models: [] };

/** Collections beside the text, which hold nothing. */
const nothingBeside: State["follow"] = (_following, to) => {
  to.reset([], 0);
  to.current(true);
  return () => {};
};

/** The outcome of a save that the Store took. */
export const accepted: CallResult<Commit> = { ok: true, value: { seq: 1, at: "2026-01-01T00:00:00Z", by: { kind: "agent" }, opId: "op", changes: [] } };

const stateWith = (live: LiveHandle, given: Pick<State, "limits" | "watchUnsent">): State => ({ ...given, get: refusing, list: refusing, commit: () => Promise.resolve(accepted), follow: nothingBeside, live: () => live });

export const fakeLive = (maxUpdateBytes: number): FakeLive => {
  const [sent, followers]: [Sent[], LiveFollower[]] = [[], []];
  const watchers = new Set<Parameters<State["watchUnsent"]>[0]>();
  let stopped = 0;
  const live: LiveHandle = {
    follow: (to) => {
      followers.push(to);
      return () => {
        stopped += 1;
      };
    },
    merge: (update) =>
      new Promise((resolve) => {
        sent.push({
          update,
          answer: async (outcome) => {
            resolve(outcome);
            await Promise.resolve();
            await Promise.resolve();
          },
        });
      }),
    history: refuse,
    at: refuse,
  };
  const watchUnsent: State["watchUnsent"] = (listen) => {
    watchers.add(listen);
    listen(0, true);
    return () => {
      watchers.delete(listen);
    };
  };
  const answering = (answered: boolean): void => {
    watchers.forEach((listen) => { listen(1, answered); });
  };
  return { state: stateWith(live, { limits: { ...LIMITS, maxUpdateBytes }, watchUnsent }), sent, followers, stopped: () => stopped, answering, watching: () => watchers.size };
};

/** The outcome of a save that the Store refused. */
export const refusedWith = (error: "InvalidParams" | "LimitExceeded" | "Forbidden"): CallResult<never> => ({
  ok: false,
  fault: { kind: "failure", failure: { error, message: "", requestId: "", retryable: false } },
});
