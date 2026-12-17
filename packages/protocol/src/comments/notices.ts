import type { DocLetters } from "../documents/types.js";

/** From the host: the threads on the view's words that are open, and the one the viewer chose. */
export interface ViewThreads {
  open: string[];
  selected?: string;
  /** The tab that the words of `selected` are in. */
  tab?: string;
}

/** From the view: the viewer chose words to comment on. */
export interface CommentsCompose {
  anchor: DocLetters;
  /** The tab that the words are in. Without it, the first. */
  tab?: string;
  quote: string;
}

/** From the view: the viewer chose a thread on its words. */
export interface CommentsSelect {
  threadId: string;
}
