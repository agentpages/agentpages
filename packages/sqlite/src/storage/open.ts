import type { DatabaseSync } from "node:sqlite";
import type { Clock, Reader, Storage, Tx, Wake } from "@agentpages/storage";
import { connect } from "../database/connect.js";
import { type LockQueue, queueOf, type Ticket } from "../locks/queue.js";
import { waitersOf } from "../locks/waiters.js";
import { readerOf } from "../rows/reads.js";
import { type FileLooking, sharing } from "../wakes/wakes.js";
import { save, txFor, type Write } from "../rows/writes.js";

export interface SqliteOptions {
  /** The file of the database. It is created when it does not exist. */
  path: string;
  clock: Clock;
  /**
   * How long a run keeps its locks after its last step, in milliseconds. A run that takes longer rejects and saves
   * nothing once another run took its place. It is also how long a step waits for the write lock of the database.
   */
  leaseMs: number;
  /** How long a run waits before it looks again for a lock that a run of another connection holds, in milliseconds. */
  retryMs: number;
}

export interface SqliteStorage extends Storage {
  /**
   * The Wake of this process, made one for every process that opens the file. It looks every `everyMs` milliseconds
   * for the wakes of the others, with one read however many wait, until the file is closed.
   */
  across(wake: Wake, looking: FileLooking): Wake;
  /** Closes the file. Every later call rejects. */
  close(): void;
}

interface Run<T> {
  ticket: Ticket;
  run: (tx: Tx) => Promise<T>;
}

/** What a run that failed with `error` rejects with, once its ticket is given back. */
const releasing =
  (queue: LockQueue) =>
  (ticket: Ticket, error: unknown): unknown => {
    try {
      queue.abandon(ticket);
      return error;
    } catch (stuck) {
      return new AggregateError([error, stuck], "The run failed and its ticket stays until its lease ends.");
    }
  };

/** Runs one after another those that take a lock in common, and saves what each wrote at its end. */
const transacting = (db: DatabaseSync, { reader, ...options }: SqliteOptions & { reader: Reader }): Storage["transact"] => {
  const txOf = txFor(db, reader);
  const queue = queueOf(db, options);
  const waiters = waitersOf(options.retryMs);
  const released = releasing(queue);
  const turnOf = async (ticket: Ticket): Promise<void> => {
    if (!queue.blocked(ticket)) return;
    await waiters.pause();
    await turnOf(ticket);
  };
  const commit = async <T>({ ticket, run }: Run<T>): Promise<T> => {
    const writes: Write[] = [];
    const result = await run(txOf(writes));
    queue.leave(ticket, () => {
      save(writes);
    });
    return result;
  };
  return async (locks, run) => {
    const ticket = queue.enter(locks);
    try {
      await turnOf(ticket);
      return await commit({ ticket, run });
    } catch (error) {
      throw released(ticket, error);
    } finally {
      waiters.wake();
    }
  };
};

/**
 * A Storage in one SQLite file, for every process on one machine that opens the file. It throws when the file is not
 * a storage of this version.
 */
export const openSqliteStorage = (options: SqliteOptions): SqliteStorage => {
  const db = connect({ path: options.path, timeout: options.leaseMs });
  const reader = readerOf(db);
  const stops: (() => void)[] = [];
  return {
    ...reader,
    transact: transacting(db, { ...options, reader }),
    across: (wake, looking) => {
      const { shared, stop } = sharing(db, { wake, ...looking });
      stops.push(stop);
      return shared;
    },
    close: () => {
      stops.forEach((stop) => {
        stop();
      });
      db.close();
    },
  };
};
