import type { LiveHandle, CallResult } from "@agentpages/client";
import type { Cancel, Commit, Timers } from "@agentpages/protocol";
import * as Y from "yjs";

/** How long typing is gathered before it is saved. */
const SAVE_MS = 250;

interface OutboxPorts {
  merge: LiveHandle["merge"];
  timers: Timers;
  /** The most bytes of one save. An update that is larger by itself is sent by itself. */
  maxUpdateBytes: number;
  /** Is told of every save that ended, and of the oldest update in it. After one that failed nothing is sent until `resume`. */
  ended: (outcome: CallResult<Commit>, oldest: Uint8Array | undefined) => void;
}

/** The updates a person makes, on their way to the Store. */
export interface Outbox {
  add: (update: Uint8Array) => void;
  /** Adds what says what the last update was, which goes with it in one save when both fit. */
  addTo: (update: Uint8Array) => void;
  /** Every update that the Store is not known to have, oldest first. */
  unsent: () => readonly Uint8Array[];
  send: () => void;
  /** Sends again what failed. */
  resume: () => void;
  close: () => void;
}

interface Line extends OutboxPorts {
  unsent: Uint8Array[];
  /** How many of them are being sent. */
  underway: number;
  way: "idle" | "gathering" | "sending" | "stopped";
  cancel: Cancel;
}

/** The oldest updates that fit in one save, and at least one. */
const nextOf = ({ unsent, maxUpdateBytes }: Line): Uint8Array[] => {
  let bytes = 0;
  return unsent.filter(({ length }, at) => {
    bytes += length;
    return at === 0 || bytes <= maxUpdateBytes;
  });
};

/** Sends nothing more until it is resumed. */
const halt = (line: Line): void => {
  line.cancel();
  line.way = "stopped";
};

const isSending = ({ way }: Line): boolean => way === "sending";

const send = async (line: Line): Promise<void> => {
  line.cancel();
  line.way = "sending";
  const next = nextOf(line);
  line.underway = next.length;
  const outcome = await line.merge(Y.mergeUpdates(next));
  line.underway = 0;
  if (!isSending(line)) return;
  if (outcome.ok) {
    line.way = "idle";
    line.unsent.splice(0, next.length);
    if (line.unsent.length > 0) gather(line);
  } else halt(line);
  line.ended(outcome, next[0]);
};

/** Sends what is there a while from now. */
const gather = (line: Line): void => {
  line.way = "gathering";
  line.cancel = line.timers.after(SAVE_MS, () => {
    void send(line);
  });
};

/** Makes an update and the last one in line one, when they fit in a save. */
const joined = ({ unsent, underway, maxUpdateBytes }: Line, update: Uint8Array): void => {
  const last = unsent.slice(underway).at(-1);
  if (last === undefined || last.length + update.length > maxUpdateBytes) unsent.push(update);
  else unsent.splice(-1, 1, Y.mergeUpdates([last, update]));
};

/** Sends one update at a time, oldest first. What is made meanwhile is merged into the next ones. */
export const createOutbox = (ports: OutboxPorts): Outbox => {
  const line: Line = { ...ports, unsent: [], underway: 0, way: "idle", cancel: () => {} };
  return {
    add: (update) => {
      line.unsent.push(update);
      if (line.way === "idle") gather(line);
    },
    addTo: (update) => {
      joined(line, update);
      if (line.way === "idle") gather(line);
    },
    unsent: () => line.unsent,
    send: () => {
      if (line.way === "gathering") void send(line);
    },
    resume: () => {
      if (line.way === "stopped") gather(line);
    },
    close: () => {
      halt(line);
    },
  };
};
