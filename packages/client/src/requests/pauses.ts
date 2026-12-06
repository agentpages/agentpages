import type { Timers } from "@agentpages/protocol";

export interface Pauses {
  /** Resolves after `ms`, or when the pauses end. Once they ended it resolves at once and arms no timer. */
  wait(ms: number): Promise<void>;
  /** Ends every pause now and stops its timer. */
  end(): void;
}

export const createPauses = (timers: Timers): Pauses => {
  const ends = new Set<() => void>();
  const state = { ended: false };
  return {
    wait: (ms) =>
      new Promise((resolve) => {
        if (state.ended) {
          resolve();
          return;
        }
        const end = (): void => {
          stop();
          resolve();
        };
        const stop = timers.after(ms, () => {
          ends.delete(end);
          resolve();
        });
        ends.add(end);
      }),
    end: () => {
      state.ended = true;
      ends.forEach((end) => {
        end();
      });
    },
  };
};
