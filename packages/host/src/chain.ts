import type { Cancel, Timers } from "@agentpages/protocol";

/** Steps that follow one another, each after a wait, until stopped. */
export interface Chain {
  /** Runs `step` after `ms`, unless the chain is stopped by then. A stopped chain takes no further step. */
  after(ms: number, step: () => Promise<void>): void;
  stopped(): boolean;
  /** Aborted when the chain is stopped. */
  readonly signal: AbortSignal;
  stop: Cancel;
}

export const createChain = (timers: Timers): Chain => {
  const stopping = new AbortController();
  const state = { cancel: (): void => {} };
  return {
    after: (ms, step) => {
      if (stopping.signal.aborted) return;
      state.cancel = timers.after(ms, () => {
        state.cancel = (): void => {};
        void step();
      });
    },
    stopped: () => stopping.signal.aborted,
    signal: stopping.signal,
    stop: () => {
      stopping.abort();
      state.cancel();
    },
  };
};
