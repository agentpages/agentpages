import type { Cancel, Timers } from "@agentpages/protocol";
import type { Key, Wake } from "@agentpages/storage";
import { createLatch, type Latch } from "./latch.js";

/** How many requests a Store holds at a time, in one process. */
export interface HoldLimits {
  perPage: number;
  total: number;
}

export interface HoldPorts {
  wake: Wake;
  timers: Timers;
}

interface Holding {
  /** The lock of the page the request waits for. */
  key: Key;
  waitMs: number;
  /** Aborted when nobody waits for the answer any more. */
  signal: AbortSignal | undefined;
}

/** A request that is held. */
export interface Hold extends Pick<Latch, "isOver" | "next"> {
  /** Makes room for another. */
  end: () => void;
}

export interface Holds {
  /** Holds a request from when it resolves. The hold is over at once when there is no room for it, or no wake would be heard. */
  open(holding: Holding): Promise<Hold>;
  /** Ends every hold, and opens no other. */
  release(): void;
}

interface Held {
  key: Key;
  latch: Latch;
}

/** Calls `run` once `signal` is aborted, also when it was before, until cancelled. */
const onAbort = (signal: AbortSignal | undefined, run: () => void): Cancel => {
  signal?.addEventListener("abort", run);
  if (signal?.aborted === true) run();
  return () => {
    signal?.removeEventListener("abort", run);
  };
};

export const createHolds = ({ wake, timers }: HoldPorts, { perPage, total }: HoldLimits): Holds => {
  const holds = new Set<Held>();
  const state = { isReleased: false };
  const hasRoom = (key: Key): boolean => !state.isReleased && holds.size < total && [...holds].filter((held) => held.key === key).length < perPage;
  const watch = (key: Key, { stir, finish }: Latch): Promise<Cancel> =>
    wake.watch(key, stir).catch((): Cancel => {
      finish();
      return () => {};
    });
  return {
    open: async ({ key, waitMs, signal }) => {
      const latch = createLatch();
      const held = { key, latch };
      if (hasRoom(key)) holds.add(held);
      else latch.finish();
      const ending = [await watch(key, latch), timers.after(waitMs, latch.finish), onAbort(signal, latch.finish), () => holds.delete(held)];
      return {
        isOver: latch.isOver,
        next: latch.next,
        end: () => {
          ending.forEach((each) => {
            each();
          });
        },
      };
    },
    release: () => {
      state.isReleased = true;
      holds.forEach(({ latch }) => {
        latch.finish();
      });
    },
  };
};
