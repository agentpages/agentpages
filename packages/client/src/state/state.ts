import type { Committed } from "@agentpages/protocol";
import type { CallPage } from "../page/call.js";
import type { Asking, Requests } from "../requests/ask.js";
import { mapped } from "../requests/outcomes.js";
import { type Follow, follow } from "./follow.js";
import { createQueue } from "./queue.js";
import type { Follower, State } from "./types.js";

export interface StatePorts {
  asking: Asking;
  requests: Requests;
  call: CallPage;
  /** Whether the host sends every commit (STATE-21). */
  hearsCommits: boolean;
  opId: () => string;
}

export interface LiveState {
  state: State;
  /** Takes a commit the host sent (STATE-21). */
  committed: (committed: Committed) => void;
  /** Stops every follower and tells each, once, that it is not current. A later follower is told the same and follows nothing. */
  close: () => void;
}

/** Tells a follower, once, that it is not current. Returns the cancel of one that follows nothing. */
const end = (call: CallPage, to: Follower): (() => void) => {
  call(() => {
    to.current(false);
  });
  return () => {};
};

interface Owned {
  /** An `opId` for a commit of this client's. */
  next: () => string;
  has: (opId: string) => boolean;
}

const owned = (opId: () => string): Owned => {
  const own = new Set<string>();
  return {
    next: () => {
      const id = opId();
      own.add(id);
      return id;
    },
    has: (id) => own.has(id),
  };
};

export const createState = ({ asking, requests, call, hearsCommits, opId }: StatePorts): LiveState => {
  const follows = new Map<Follow, Follower>();
  const own = owned(opId);
  const live = { open: true };
  const committed = ({ scope, commit }: Committed): void => {
    [...follows.keys()].filter((one) => one.following.scope === scope).forEach((one) => {
      one.offer(commit);
    });
  };
  const queue = createQueue({ requests, limits: asking.limits, call, committed });
  const begin = (one: Follow, to: Follower): (() => void) => {
    follows.set(one, to);
    return () => {
      if (follows.delete(one)) one.stop();
    };
  };
  return {
    state: {
      get: async (params) => mapped(await requests.ask({ method: "agentpages/state/get", params }), (got) => got.document),
      list: (params) => requests.ask({ method: "agentpages/state/list", params }),
      commit: ({ scope, ops }) => queue.add({ scope, opId: own.next(), ops }),
      watchUnsent: queue.watch,
      follow: (following, to) => (live.open ? begin(follow({ asking, call, hearsCommits, isOwn: own.has }, { following, to }), to) : end(call, to)),
    },
    committed,
    close: () => {
      live.open = false;
      [...follows.keys()].forEach((one) => {
        one.stop();
      });
      follows.forEach((to, one) => {
        follows.delete(one);
        end(call, to);
      });
    },
  };
};
