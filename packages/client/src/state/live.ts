import { type Cancel, fromBase64, type StateGetResult, toBase64 } from "@agentpages/protocol";
import type { Requests } from "../requests/ask.js";
import { mapped } from "../requests/outcomes.js";
import type { CallResult } from "../requests/types.js";
import type { FollowedState } from "./follow.js";
import type { LiveHandle, LiveFollower, State } from "./types.js";

interface Named {
  collection: string;
  id: string;
}

const stateIn = ({ state }: StateGetResult): Uint8Array | null => (state === undefined ? null : fromBase64(state));

const get = (requests: Requests, params: Named & { revision?: number }): Promise<CallResult<StateGetResult>> =>
  requests.ask({ method: "agentpages/state/get", params: { scope: "page", ...params } });

/**
 * A live document, as a view follows it (LIVE-14): it reads the `seq` of a list, then the document, which is at least as
 * new. A change without an update changed nothing of it.
 */
const updatesOf = (named: Named, to: LiveFollower): FollowedState => ({
  following: { scope: "page", collections: [named.collection] },
  to: {
    apply: ({ changes }) => {
      changes
        .filter(({ id }) => id === named.id)
        .forEach(({ update }) => {
          if (update !== undefined) to.merge(fromBase64(update));
        });
    },
    current: (current) => {
      to.current(current);
    },
  },
  read: async (requests) => {
    const listed = await requests.ask({ method: "agentpages/state/list", params: { scope: "page", collection: named.collection, limit: 1 } });
    if (!listed.ok) return listed;
    return mapped(await get(requests, named), (got) => ({
      lists: [{ seq: listed.value.seq, documents: got.document === null ? [] : [got.document] }],
      reset: () => {
        to.reset(stateIn(got));
      },
    }));
  },
});

export interface LivePorts {
  requests: Requests;
  commit: State["commit"];
  begin: (followed: FollowedState) => Cancel;
  maxUpdateBytes: number;
}

export const liveOf = (named: Named, { requests, commit, begin, maxUpdateBytes }: LivePorts): LiveHandle => ({
  maxUpdateBytes,
  follow: (to) => begin(updatesOf(named, to)),
  merge: (update) => commit({ scope: "page", ops: [{ op: "merge", ...named, update: toBase64(update) }] }),
  history: (paging) => requests.ask({ method: "agentpages/state/history", params: { scope: "page", ...named, ...paging } }),
  at: async (revision) => mapped(await get(requests, { ...named, revision }), stateIn),
});
