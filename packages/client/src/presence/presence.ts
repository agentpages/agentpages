import { type Cancel, type JsonObject, type NotificationName, type Peer, type PresenceLimits, presenceProblem, type Present } from "@agentpages/protocol";
import type { CallPage } from "../page/call.js";

/** Which views of the page are open now, and what each shows the others. */
export interface Presence<T extends JsonObject> {
  /**
   * Shows `data` to the other views, in place of what this one showed before. Call it as often as it changes: the host
   * sends the newest. It throws a `RangeError` when `data` is more than `maxDataBytes`, which is 1 KB on most hosts.
   */
  set(data: T): void;
  /** Calls `to` now, and whenever it changes, with every other view that is present. Never with this one. */
  follow(to: (others: Present<T>[]) => void): Cancel;
}

/**
 * The presence of a page whose views show a `T`. Another view may send anything, so `read` gives what it sent as a `T`,
 * or nothing when it is none: that view is then left out.
 */
export type PresenceOf = <T extends JsonObject>(read: (data: JsonObject) => T | undefined) => Presence<T>;

const SET: NotificationName = "agentpages/presence/set";

export interface LivePresence {
  presence: PresenceOf;
  /** Takes the list a host sends. */
  others: (others: Present[]) => void;
}

interface Asking {
  peer: Peer;
  call: CallPage;
  limits: PresenceLimits;
}

export const createPresence = ({ peer, call, limits }: Asking): LivePresence => {
  const state: { others: Present[] } = { others: [] };
  const listeners = new Set<() => void>();
  return {
    presence: (read) => ({
      set: (data) => {
        const problem = presenceProblem({ data, limits });
        if (problem !== undefined) throw new RangeError(problem.message);
        peer.notify({ method: SET, params: { data } });
      },
      follow: (to) => {
        const tell = (): void => {
          call(() => {
            to(state.others.flatMap(({ key, name, data }) => {
              const known = read(data);
              return known === undefined ? [] : [{ key, name, data: known }];
            }));
          });
        };
        listeners.add(tell);
        tell();
        return () => {
          listeners.delete(tell);
        };
      },
    }),
    others: (others) => {
      state.others = others;
      listeners.forEach((tell) => {
        tell();
      });
    },
  };
};
