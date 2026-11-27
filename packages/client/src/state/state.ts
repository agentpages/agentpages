import type { Committed, Limits, Timers } from "@agentpages/protocol";
import type { Requests } from "../requests/ask.js";
import { mapped } from "../requests/outcomes.js";
import { type Follow, follow } from "./follow.js";
import { createQueue } from "./queue.js";
import type { State } from "./types.js";

export interface StatePorts {
  requests: Requests;
  timers: Timers;
  limits: Limits;
  opId: () => string;
}

export interface LiveState {
  state: State;
  /** Takes a commit the host sent (STATE-21). */
  committed: (committed: Committed) => void;
  /** Stops following. */
  close: () => void;
}

export const createState = ({ requests, timers, limits, opId }: StatePorts): LiveState => {
  const follows = new Set<Follow>();
  const committed = ({ scope, commit }: Committed): void => {
    [...follows].filter((one) => one.following.scope === scope).forEach((one) => {
      one.offer(commit);
    });
  };
  const queue = createQueue({ requests, limits, committed });
  const stop = (one: Follow): void => {
    one.stop();
    follows.delete(one);
  };
  return {
    state: {
      get: async (params) => mapped(await requests.ask({ method: "agentpages/state/get", params }), (got) => got.document),
      list: (params) => requests.ask({ method: "agentpages/state/list", params }),
      commit: ({ scope, ops }) => queue.add({ scope, opId: opId(), ops }),
      watchUnsent: queue.watch,
      follow: (following, to) => {
        const one = follow({ requests, timers, limits }, { following, to });
        follows.add(one);
        return () => {
          stop(one);
        };
      },
    },
    committed,
    close: () => {
      follows.forEach(stop);
    },
  };
};
