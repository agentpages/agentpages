import type { Cancel, CommentsCompose, Peer, ViewThreads } from "@agentpages/protocol";
import type { CallPage } from "../page/call.js";

/** The threads on the page's words, as section 4.8 of the spec has a host and a view tell each other of them. */
export interface Threads {
  /** Calls `listener` with each list of open threads the host sends, until cancelled. */
  watch(listener: (threads: ViewThreads) => void): Cancel;
  /** Tells the host that the viewer chose letters to comment on. */
  compose(chosen: CommentsCompose): void;
  /** Tells the host that the viewer chose a thread. */
  select(threadId: string): void;
}

export interface ThreadsPart {
  threads: Threads;
  /** What the host sent. */
  told: (threads: ViewThreads) => void;
}

export const createThreads = ({ peer, call }: { peer: Peer; call: CallPage }): ThreadsPart => {
  const listeners = new Set<(threads: ViewThreads) => void>();
  return {
    told: (threads) => {
      for (const listener of listeners) call(() => { listener(threads); });
    },
    threads: {
      watch: (listener) => {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
      },
      compose: (params) => { peer.notify({ method: "agentpages/comments/compose", params }); },
      select: (threadId) => { peer.notify({ method: "agentpages/comments/select", params: { threadId } }); },
    },
  };
};
