import type { LiveHandle, CallResult } from "@agentpages/client";
import type { Cancel, Commit, Timers } from "@agentpages/protocol";
import * as Y from "yjs";

/** How long typing is gathered before it is saved. */
const SAVE_MS = 250;

export interface OutboxPorts {
  merge: LiveHandle["merge"];
  maxUpdateBytes: LiveHandle["maxUpdateBytes"];
  timers: Timers;
  /** Is told of every save that ended, and of the update it sent. After one that failed nothing is sent until `resume`. */
  ended: (outcome: CallResult<Commit>, update: Uint8Array) => void;
}

/** The updates a person makes, on their way to the Store. */
export interface Outbox {
  add: (update: Uint8Array) => void;
  /** Every update that the Store is not known to have, oldest first. */
  unsent: () => Uint8Array[];
  send: () => void;
  /** Sends again, starting with these updates in place of the unsent ones. */
  resume: (updates: Uint8Array[]) => void;
  close: () => void;
}

interface Line extends OutboxPorts {
  waiting: Uint8Array[];
  /** What is on its way. */
  sent: Uint8Array | undefined;
  stopped: boolean;
  cancel: Cancel;
}

const NOTHING: Cancel = () => {};

const isOnItsWay = ({ sent }: Line, update: Uint8Array): boolean => sent === update;

/** How many of the first updates the Store takes as one. One that is too large alone goes alone. */
const fitting = ({ waiting, maxUpdateBytes }: Line): number => {
  let bytes = 0;
  const end = waiting.findIndex((update) => {
    bytes += update.length;
    return bytes > maxUpdateBytes;
  });
  return end === -1 ? waiting.length : Math.max(1, end);
};

const send = async (line: Line): Promise<void> => {
  if (line.stopped || line.sent !== undefined || line.waiting.length === 0) return;
  line.cancel();
  const update = Y.mergeUpdates(line.waiting.splice(0, fitting(line)));
  Object.assign(line, { sent: update, cancel: NOTHING });
  const outcome = await line.merge(update);
  if (!isOnItsWay(line, update)) return;
  line.sent = undefined;
  line.stopped = !outcome.ok;
  if (!outcome.ok) line.waiting.unshift(update);
  if (line.waiting.length > 0) gather(line);
  line.ended(outcome, update);
};

/** Sends what waits, a while after the first of it. */
const gather = (line: Line): void => {
  if (line.cancel !== NOTHING || line.sent !== undefined || line.stopped) return;
  line.cancel = line.timers.after(SAVE_MS, () => {
    line.cancel = NOTHING;
    void send(line);
  });
};

/** Sends one update at a time. What is made meanwhile is merged into the next ones, each no larger than the Store takes. */
export const createOutbox = (ports: OutboxPorts): Outbox => {
  const line: Line = { ...ports, waiting: [], sent: undefined, stopped: false, cancel: NOTHING };
  const close = (): void => {
    line.cancel();
    Object.assign(line, { cancel: NOTHING, stopped: true });
  };
  return {
    add: (update) => {
      line.waiting.push(update);
      gather(line);
    },
    unsent: () => [...(line.sent === undefined ? [] : [line.sent]), ...line.waiting],
    send: () => {
      void send(line);
    },
    resume: (updates) => {
      close();
      Object.assign(line, { waiting: updates, sent: undefined, stopped: false });
      if (updates.length > 0) gather(line);
    },
    close,
  };
};
