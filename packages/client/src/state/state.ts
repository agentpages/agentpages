import type { Cancel, Committed } from "@agentpages/protocol";
import type { CallPage } from "../page/call.js";
import type { Asking, Requests } from "../requests/ask.js";
import { mapped } from "../requests/outcomes.js";
import { listing } from "./documents.js";
import { type Follow, follow, type FollowedState } from "./follow.js";
import { liveOf } from "./live.js";
import { createQueue } from "./queue.js";
import type { State } from "./types.js";

export interface StatePorts {
  asking: Asking;
  requests: Requests;
  call: CallPage;
  opId: () => string;
  /** The largest update that the Store takes. */
  maxUpdateBytes: number;
}

export interface LiveState {
  state: State;
  /** Takes a commit the host sent (STATE-21). */
  committed: (committed: Committed) => void;
  /** Stops every follower and tells each, once, that it is not current. A later follower is told the same and follows nothing. */
  close: () => void;
}

/** Tells a follower, once, that it is not current. Returns the cancel of one that follows nothing. */
const end = (call: CallPage, to: FollowedState["to"]): (() => void) => {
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

export const createState = ({ asking, requests, call, opId, maxUpdateBytes }: StatePorts): LiveState => {
  const [follows, own, live] = [new Map<Follow, FollowedState["to"]>(), owned(opId), { open: true }];
  const committed = ({ scope, commit }: Committed): void => {
    [...follows.keys()].filter((one) => one.following.scope === scope).forEach((one) => {
      one.offer(commit);
    });
  };
  const queue = createQueue({ requests, limits: asking.limits, call, committed });
  const begin = (followed: FollowedState): Cancel => {
    if (!live.open) return end(call, followed.to);
    const one = follow({ asking, call, isOwn: own.has }, followed);
    follows.set(one, followed.to);
    return () => {
      if (follows.delete(one)) one.stop();
    };
  };
  const commit: State["commit"] = ({ scope, ops }) => queue.add({ scope, opId: own.next(), ops });
  return {
    state: {
      get: async (params) => mapped(await requests.ask({ method: "agentpages/state/get", params }), (got) => got.document),
      list: (params) => requests.ask({ method: "agentpages/state/list", params }),
      commit,
      watchUnsent: queue.watch,
      follow: (following, to) => begin(listing(following, to)),
      live: (document) => liveOf(document, { requests, commit, begin, maxUpdateBytes }),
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
