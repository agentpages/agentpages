import type { REACTIONS } from "../documents/values.js";
import type { Viewer } from "../identity/types.js";

/** The live document whose words carry a thread, as the mark of the thread on them. */
export interface ThreadAnchor {
  collection: string;
  id: string;
}

export interface Thread {
  id: string;
  pageId: string;
  version: number;
  quote?: string;
  anchor?: ThreadAnchor;
  /** The words that carry the thread now. A thread with an `anchor` and no `words` is detached. */
  words?: string;
  status: "open" | "resolved";
  /** Sent to the agent by a viewer, and not answered by it since. */
  to?: "agent";
  /** The `comments` of the page's heads when the thread last changed. */
  seq: number;
  entries: Entry[];
}

/** Who reacted to an entry with one emoji: viewers, and `null` for an agent. */
export interface Reaction {
  emoji: (typeof REACTIONS)[number];
  by: (Viewer | null)[];
}

export interface Entry {
  id: string;
  author: Viewer | null;
  body: string;
  createdAt: string;
  reactions?: Reaction[];
}
