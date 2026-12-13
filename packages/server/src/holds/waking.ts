import type { Cancel } from "@agentpages/protocol";
import type { Clock, Key, Wake } from "@agentpages/storage";
import { causeOf, written } from "../pipeline/log.js";
import type { Logger } from "../ports/logger.js";

export interface WakingPorts {
  wake: Wake;
  logger: Logger;
  clock: Clock;
}

interface Watching {
  woken: () => void;
  /** Called once it is watched. */
  begun: () => void;
  /** Called when it cannot be watched. */
  failed: () => void;
}

/** A `Wake` that nobody waits for: it may be another process, so it can hang, and what it rejects with or throws is logged. */
export interface Waking {
  wake(keys: Key[]): void;
  watch(key: Key, watching: Watching): Cancel;
}

export const createWaking = ({ wake, logger, clock }: WakingPorts): Waking => {
  const report = (error: unknown): void => {
    void written(logger, { at: new Date(clock.now()).toISOString(), source: "wake", cause: causeOf(error) });
  };
  return {
    wake: (keys) => {
      keys.forEach((key) => {
        void Promise.resolve(key).then((page) => wake.wake(page)).catch(report);
      });
    },
    watch: (key, { woken, begun, failed }) => {
      const watched = Promise.resolve(key)
        .then((page) => wake.watch(page, woken))
        .then((unwatch) => {
          begun();
          return unwatch;
        })
        .catch((error: unknown) => {
          report(error);
          failed();
          return (): void => {};
        });
      const end = async (): Promise<void> => {
        const unwatch = await watched;
        unwatch();
      };
      return () => {
        end().catch(report);
      };
    },
  };
};
