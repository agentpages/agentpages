import { SETTLE_QUIET_MS } from "@agentpages/protocol";

export interface Quiet {
  began: (request: unknown) => void;
  ended: (request: unknown) => void;
  /** Resolves once no request has been pending for 500 ms from now on. */
  quiet: () => Promise<void>;
}

/** Follows the requests of a page. */
export const createQuiet = (): Quiet => {
  const pending = new Set<unknown>();
  const state: { waiting: (() => void)[]; timer?: NodeJS.Timeout } = { waiting: [] };
  const wake = (): void => {
    state.waiting.forEach((resolve) => {
      resolve();
    });
    state.waiting = [];
  };
  const restart = (): void => {
    clearTimeout(state.timer);
    if (pending.size === 0) state.timer = setTimeout(wake, SETTLE_QUIET_MS);
  };
  return {
    began: (request) => {
      pending.add(request);
      restart();
    },
    ended: (request) => {
      pending.delete(request);
      restart();
    },
    quiet: () =>
      new Promise((resolve) => {
        state.waiting.push(resolve);
        restart();
      }),
  };
};
