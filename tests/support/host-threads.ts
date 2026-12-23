import type { Threads } from "@agentpages/client";
import type { CommentsCompose, ViewThreads } from "@agentpages/protocol";

interface HostThreads {
  threads: Threads;
  tell: (told: ViewThreads) => void;
  /** What the person asked to comment on. */
  composed: CommentsCompose[];
  selected: string[];
}

/** The threads of a host that the test speaks for. */
export const hostThreads = (): HostThreads => {
  const listeners: ((told: ViewThreads) => void)[] = [];
  const [composed, selected]: [CommentsCompose[], string[]] = [[], []];
  return {
    composed,
    selected,
    tell: (told) => { for (const listener of listeners) listener(told); },
    threads: {
      watch: (listener) => {
        listeners.push(listener);
        return () => {};
      },
      compose: (chosen) => { composed.push(chosen); },
      select: (threadId) => { selected.push(threadId); },
    },
  };
};
