import type { CommentsCompose, Thread, ViewThreads } from "@agentpages/protocol";
import { createTurns } from "../asking/turns.js";
import type { CommentsScreen, Draft, DraftTarget, Shell, ShellPorts } from "../types.js";
import { createDrafts } from "./drafts.js";
import { listThreads } from "./threads.js";

export interface Comments extends Pick<Shell, "toggleComments" | "write" | "send" | "resolve" | "reopen" | "react" | "select" | "compose"> {
  screen: () => CommentsScreen;
  /** What the view is to be told of the threads on its words. */
  inView: () => ViewThreads;
  /** Lists the threads. */
  list: () => void;
}

interface State {
  shown: boolean;
  threads: Thread[];
  selected?: string;
  /** The letters the viewer chose for the comment that starts a thread. */
  chosen?: CommentsCompose | undefined;
  problem?: string;
}

interface Around {
  /** Follows every change of the screen of the comments. */
  changed: () => void;
  /** Whether the viewer has the page. Nothing is listed while they do not. */
  isOpen: () => boolean;
}

const selectedIn = ({ selected }: State): { selected?: string } => (selected === undefined ? {} : { selected });

const screenOf = (state: State, get: (target: DraftTarget) => Draft): CommentsScreen => ({
  shown: state.shown,
  threads: state.threads.map((thread) => ({ thread, reply: get(thread.id) })),
  start: { ...get(null), ...(state.chosen && { quote: state.chosen.quote }) },
  ...selectedIn(state),
  ...(state.problem === undefined ? {} : { problem: state.problem }),
});

/** The chosen thread, and the tab its words are in. */
const chosenIn = (state: State): Pick<ViewThreads, "selected" | "tab"> => {
  const anchor = state.threads.find((thread) => thread.id === state.selected)?.anchor;
  return { ...selectedIn(state), ...(anchor && { tab: anchor.id }) };
};

/** The open threads on the words of the view, and the chosen one. */
const inViewOf = (state: State): ViewThreads => ({
  open: state.threads.filter((thread) => thread.status === "open" && thread.words !== undefined).map((thread) => thread.id),
  ...chosenIn(state),
});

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
  const { get, ...drafts } = createDrafts(ports, {
    changed,
    sent: () => {
      state.chosen = undefined;
      void list();
    },
    anchor: () => state.chosen,
  });
  const show = (changes: Partial<State>): void => {
    Object.assign(state, changes);
    changed();
  };
  return {
    ...drafts,
    screen: () => screenOf(state, get),
    inView: () => inViewOf(state),
    list: () => void list(),
    toggleComments: () => {
      show({ shown: !state.shown });
    },
    select: (threadId) => {
      show({ shown: true, selected: threadId });
    },
    compose: (chosen) => {
      show({ shown: true, chosen });
    },
  };
};
