import type { DatabaseSync } from "node:sqlite";
import type { Key, Wake } from "@agentpages/storage";
import { atomically } from "../database/connect.js";

export interface FileLooking {
  /** How long it waits between two looks for the wakes of other processes, in milliseconds. */
  everyMs: number;
}

type Row = Record<string, unknown>;

interface Sharing extends FileLooking {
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
  const save = (lock: Key): number =>
    atomically(db, () => {
      const number = Number(add.run(lock).lastInsertRowid);
      forget.run(number - KEPT);
      return number;
    });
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
        const number = save(lock);
        if (number === last.number + 1) last.number = number;
      },
      watch: (lock, woken) => wake.watch(lock, woken),
    },
    stop: () => {
      clearInterval(timer);
    },
  };
};
