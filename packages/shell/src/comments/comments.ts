import type { Thread } from "@agentpages/protocol";
import { createTurns } from "../asking/turns.js";
import type { CommentsScreen, Shell, ShellPorts } from "../types.js";
import { createDrafts } from "./drafts.js";
import { listThreads } from "./threads.js";

export interface Comments extends Pick<Shell, "toggleComments" | "write" | "send" | "resolve"> {
  screen: () => CommentsScreen;
  /** Lists the threads. */
  list: () => void;
}

interface State {
  shown: boolean;
  threads: Thread[];
  problem?: string;
}

interface Around {
  /** Follows every change of the screen of the comments. */
  changed: () => void;
  /** Whether the viewer has the page. Nothing is listed while they do not. */
  isOpen: () => boolean;
}

/** The comments of the page. */
export const createComments = (ports: ShellPorts, { changed, isOpen }: Around): Comments => {
  const takeTurn = createTurns();
  const state: State = { shown: false, threads: [] };
  const list = async (): Promise<void> => {
    if (!isOpen()) return;
    const isLast = takeTurn();
    const listed = await listThreads(ports, () => isLast() && isOpen());
    if (listed === undefined) return;
    delete state.problem;
    Object.assign(state, listed);
    changed();
  };
  const { get, ...drafts } = createDrafts(ports, { changed, sent: () => void list() });
  return {
    ...drafts,
    screen: () => ({
      ...state,
      threads: state.threads.map((thread) => ({ thread, reply: get(thread.id) })),
      start: get(null),
    }),
    list: () => void list(),
    toggleComments: () => {
      state.shown = !state.shown;
      changed();
    },
  };
};
