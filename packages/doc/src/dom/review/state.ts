import type { CommentsCompose, DocNames, ViewThreads } from "@agentpages/protocol";
import type { Author } from "@agentpages/prose";
import { EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";

/** What the editor tells the host of threads, and hears of them. */
export interface ThreadPorts {
  /** Lets the person write a comment on letters they chose, once the letters are saved. */
  compose: (chosen: CommentsCompose) => void;
  select: (threadId: string) => void;
  /** What the chips of the document name now. */
  names: () => Omit<DocNames, "me">;
  /** What the host last said of the threads. */
  told: () => ViewThreads | undefined;
}

/** How a person reviews the document: the threads the host says are open, and whether they suggest. */
export interface Reviewing {
  /** Nothing until the host says which threads are open: then the person can comment. */
  threads?: ViewThreads | undefined;
  /** Who the person is. Nothing for one who is not signed in, who cannot suggest. */
  author?: Author;
  /** Who suggests: the person, while they do. */
  suggesting?: Author | undefined;
}

export const REVIEW: PluginKey<Reviewing> = new PluginKey("review");

export const reviewOf = (state: EditorState): Reviewing => REVIEW.getState(state) ?? {};

const changes = new WeakMap<Transaction, Partial<Reviewing>>();

/** Changes how the person reviews. */
export const reviewing = (edit: Transaction, changed: Partial<Reviewing>): Transaction => {
  changes.set(edit, changed);
  return edit;
};

/** How an edit changes the way the person reviews, if it does. */
export const changeIn = (edit: Transaction): Partial<Reviewing> | undefined => changes.get(edit);

/** How the person reviews after an edit. */
export const reviewAfter = (edit: Transaction, review: Reviewing): Reviewing => ({ ...review, ...changeIn(edit) });

/** An editor between two tabs: it shows nothing, and keeps how the person reviews. */
export const between = (state: EditorState): EditorState => {
  const kept = reviewOf(state);
  return EditorState.create({ schema: state.schema, plugins: [new Plugin({ key: REVIEW, state: { init: () => kept, apply: reviewAfter } })] });
};
