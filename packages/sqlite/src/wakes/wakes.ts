import type { DatabaseSync } from "node:sqlite";
import type { Wake } from "@agentpages/storage";
import { atomically } from "../database/connect.js";

export interface Looking {
  /** How long it waits between two looks for the wakes of other processes, in milliseconds. */
  everyMs: number;
}

type Row = Record<string, unknown>;

interface Sharing extends Looking {
  /** The Wake of this process. */
  wake: Wake;
}

/** How many wakes the file keeps, for processes that have not looked since. */
const KEPT = 10_000;

/** A read that fails finds nothing, and the next one finds it. */
const rowsOf = (read: () => Row[]): Row[] => {
  try {
    return read();
  } catch {
    return [];
  }
};

/** Makes every wake of one process one of all that open the file, until stopped. */
export const sharing = (db: DatabaseSync, { wake, everyMs }: Sharing): { shared: Wake; stop: () => void } => {
  const add = db.prepare("INSERT INTO wakes(lock) VALUES(?)");
  const forget = db.prepare("DELETE FROM wakes WHERE number<=?");
  const since = db.prepare("SELECT lock, max(number) AS number FROM wakes WHERE number>? GROUP BY lock");
  const last = { number: 0 };
  const look = (): void => {
    for (const { lock, number } of rowsOf(() => since.all(last.number))) {
      last.number = Math.max(last.number, Number(number));
      void wake.wake(String(lock));
    }
  };
  look();
  const timer = setInterval(look, everyMs);
  return {
    shared: {
      wake: async (lock) => {
        await wake.wake(lock);
        atomically(db, () => forget.run(Number(add.run(lock).lastInsertRowid) - KEPT));
      },
      watch: (lock, woken) => wake.watch(lock, woken),
    },
    stop: () => {
      clearInterval(timer);
    },
  };
};
