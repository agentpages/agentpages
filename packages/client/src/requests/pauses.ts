import type { Timers } from "@agentpages/protocol";

export interface Pauses {
  /** Resolves after `ms`, or when the pauses end. */
  wait(ms: number): Promise<void>;
  /** Ends every pause now and stops its timer. */
  end(): void;
}

export const createPauses = (timers: Timers): Pauses => {
  const ends = new Set<() => void>();
  return {
    wait: (ms) =>
      new Promise((resolve) => {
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
      ends.forEach((end) => {
        end();
      });
    },
  };
};
