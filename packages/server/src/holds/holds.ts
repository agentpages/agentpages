import type { Cancel, Timers } from "@agentpages/protocol";
import type { Key } from "@agentpages/storage";
import { createLatch, type Latch } from "./latch.js";
import type { Waking } from "./waking.js";

/** How many requests a Store holds at a time, in one process. */
export interface HoldLimits {
  perPage: number;
  total: number;
}

export interface HoldPorts {
  waking: Waking;
  timers: Timers;
}

interface Holding {
  /** The lock of the page the request waits for. */
  key: Key;
  waitMs: number;
  /** Aborted when nobody waits for the answer any more. */
  signal: AbortSignal | undefined;
  /** Calls `stir` when something else may have ended the wait, until cancelled. */
  watch?: ((stir: () => void) => Cancel) | undefined;
}

/** A request that is held. */
export interface Hold extends Pick<Latch, "isOver" | "next"> {
  /** Makes room for another. */
  end: () => void;
}

export interface Holds {
  /** Holds a request. It is first stirred once a wake would be heard, and is over at once when there is no room for it. */
  open(holding: Holding): Hold;
  /** Ends every hold, and opens no other. */
  release(): void;
}

interface Held {
  key: Key;
  latch: Latch;
}

/** Calls `run` once `signal` is aborted, also when it was before. The signal is that of one request, and goes with it. */
const onAbort = (signal: AbortSignal | undefined, run: () => void): void => {
  signal?.addEventListener("abort", run);
  if (signal?.aborted === true) run();
};

export const createHolds = ({ waking, timers }: HoldPorts, { perPage, total }: HoldLimits): Holds => {
  const holds = new Set<Held>();
  const released = new AbortController();
  const hasRoom = (key: Key): boolean => !released.signal.aborted && holds.size < total && [...holds].filter((held) => held.key === key).length < perPage;
  return {
    open: ({ key, waitMs, signal, watch }) => {
      const latch = createLatch();
      const { isOver, next, stir, finish } = latch;
      if (!hasRoom(key)) finish();
      if (isOver()) return { isOver, next, end: () => {} };
      const held = { key, latch };
      holds.add(held);
      onAbort(signal, finish);
      const unwatch = watch?.(stir);
      const ending = [timers.after(waitMs, finish), waking.watch(key, { woken: stir, begun: stir, failed: finish }), () => unwatch?.(), () => holds.delete(held)];
      return {
        isOver,
        next,
        end: () => {
          ending.forEach((each) => {
            each();
          });
        },
      };
    },
    release: () => {
      released.abort();
      holds.forEach(({ latch }) => {
        latch.finish();
      });
    },
  };
};
