import type { Cancel, JsonObject, Timers } from "@agentpages/protocol";

/** How often, and for how long, a host sends the same again for a view that the viewer cannot see (HOST-25). */
const AWAY_EVERY_MS = 2000;
const AWAY_FOR_MS = 240_000;

const NEVER = Infinity;
const LONG_AGO = Number.MIN_SAFE_INTEGER;

export interface SenderPorts {
  timers: Timers;
  now: () => number;
  /** Sends what a view shows to the Store. It never rejects. */
  send: (data: JsonObject) => Promise<unknown>;
}

/** Sends the newest of what a view shows: one at a time, and no faster than the Store asks. */
export interface Sender {
  offer: (data: JsonObject) => void;
  /** Sends the newest again, if there is one. */
  repeat: () => void;
  /** The least time between two. It sends nothing while that is infinite, as it is at first: the Store does not answer. */
  pace: (ms: number) => void;
  /** Whether the viewer can see the page now. */
  seen: (isSeen: boolean) => void;
}

interface State {
  data?: JsonObject;
  isUnsent: boolean;
  isSending: boolean;
  sentAt: number;
  paceMs: number;
  /** Until when it sends the same again. */
  awayUntil: number;
  cancel: Cancel;
}

const nothing = (): void => {};

/** The time from the last send to the next. */
const gapOf = ({ isUnsent, isSending, paceMs, awayUntil }: State, now: number): number => {
  if (isSending || paceMs === NEVER) return NEVER;
  if (isUnsent) return paceMs;
  return now < awayUntil ? AWAY_EVERY_MS : NEVER;
};

export const createSender = ({ timers, now, send }: SenderPorts): Sender => {
  const state: State = { isUnsent: false, isSending: false, sentAt: LONG_AGO, paceMs: NEVER, awayUntil: LONG_AGO, cancel: nothing };
  const change = (changed: Partial<State>): void => {
    Object.assign(state, changed);
    state.cancel();
    state.cancel = nothing;
    if (state.data !== undefined) plan(state.data);
  };
  const go = async (data: JsonObject): Promise<void> => {
    Object.assign(state, { isUnsent: false, isSending: true, sentAt: now(), cancel: nothing });
    await send(data);
    change({ isSending: false });
  };
  const plan = (data: JsonObject): void => {
    const waitMs = state.sentAt + gapOf(state, now()) - now();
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
      change({ awayUntil: isSeen ? LONG_AGO : now() + AWAY_FOR_MS });
    },
  };
};
