import { type Answer, type Cancel, type JsonObject, retryWaitMs, type Timers } from "@agentpages/protocol";

/** How often, and for how long, a host sends the same again for a view that the viewer cannot see (HOST-25). */
const AWAY_EVERY_MS = 2000;
const AWAY_FOR_MS = 240_000;

const NEVER = Infinity;
const LONG_AGO = Number.MIN_SAFE_INTEGER;

export interface SenderPorts {
  timers: Timers;
  now: () => number;
  random: () => number;
  /** The most that failures in a row add to the wait. */
  maxBackoffMs: number;
  /** Sends what a view shows to the Store. It never rejects. */
  send: (data: JsonObject) => Promise<Answer>;
}

/** Sends the newest of what a view shows: one at a time, and no faster than the Store asks. */
export interface Sender {
  offer: (data: JsonObject) => void;
  /** Sends the newest again, if there is one. */
  repeat: () => void;
  /** The least time between two while the viewer can see the page. It sends nothing then while that is infinite, as it is at first: the Store does not answer. */
  pace: (ms: number) => void;
  /** Whether the viewer can see the page now. */
  seen: (isSeen: boolean) => void;
  /** Sends nothing more. */
  stop: Cancel;
}

interface State {
  data?: JsonObject;
  isUnsent?: boolean;
  isSending: boolean;
  isStopped: boolean;
  isSeen?: boolean;
  sentAt: number;
  paceMs: number;
  /** How many in a row failed, and until when it sends nothing for that. */
  failures: number;
  retryAt: number;
  /** Until when it sends for a view that nobody sees. */
  awayUntil: number;
  cancel: Cancel;
}

const nothing = (): void => {};

/** The time from the last send to the next. */
const gapOf = ({ isUnsent, isSeen, paceMs, awayUntil }: State, now: number): number => {
  const isNew = isUnsent === true;
  if (isSeen !== false) return isNew ? paceMs : NEVER;
  if (now >= awayUntil) return NEVER;
  return isNew ? Math.min(paceMs, AWAY_EVERY_MS) : AWAY_EVERY_MS;
};

/** When it sends next. */
const nextAt = (state: State, now: number): number =>
  state.isSending || state.isStopped ? NEVER : Math.max(state.sentAt + gapOf(state, now), state.retryAt);

/** What did not arrive waits as a view does before a retry (REL-12), and goes as whatever is the newest then. After a refusal nothing goes for the longest wait. */
const afterwards = ([answer, failures]: [Answer, number], { now, random, maxBackoffMs }: Omit<SenderPorts, "send" | "timers">): Partial<State> => {
  if (answer.kind !== "failure") return { failures: 0 };
  if (!answer.failure.retryable) return { failures: 0, retryAt: now() + maxBackoffMs };
  const waitMs = (answer.failure.retryAfterMs ?? 0) + Math.min(retryWaitMs({ attempt: failures }, random), maxBackoffMs);
  return { isUnsent: true, failures: failures + 1, retryAt: now() + waitMs };
};

const START: State = { isSending: false, isStopped: false, sentAt: LONG_AGO, paceMs: NEVER, failures: 0, retryAt: LONG_AGO, awayUntil: LONG_AGO, cancel: nothing };

export const createSender = ({ timers, now, send, ...retrying }: SenderPorts): Sender => {
  const state: State = { ...START };
  const change = (changed: Partial<State>): void => {
    Object.assign(state, changed);
    state.cancel();
    state.cancel = nothing;
    if (state.data !== undefined) plan(state.data);
  };
  const go = async (data: JsonObject): Promise<void> => {
    Object.assign(state, { isUnsent: false, isSending: true, sentAt: now(), cancel: nothing });
    change({ isSending: false, ...afterwards([await send(data), state.failures], { now, ...retrying }) });
  };
  const plan = (data: JsonObject): void => {
    const waitMs = nextAt(state, now()) - now();
    if (waitMs <= 0) void go(data);
    else if (waitMs !== NEVER) state.cancel = timers.after(waitMs, () => void go(data));
  };
  return {
    offer: (data) => {
      change({ data, isUnsent: true });
    },
    repeat: () => {
      change({ isUnsent: true });
    },
    pace: (paceMs) => {
      change({ paceMs });
    },
    seen: (isSeen) => {
      change(isSeen ? { isSeen, isUnsent: true } : { isSeen, awayUntil: now() + AWAY_FOR_MS });
    },
    stop: () => {
      change({ isStopped: true });
    },
  };
};
