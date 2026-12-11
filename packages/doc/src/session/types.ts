import type { State } from "@agentpages/client";
import type { Cancel, StateLimits, Timers, ViewerAccess } from "@agentpages/protocol";
import type { EditorState, Plugin, Transaction } from "prosemirror-state";

/** The limits of the host that bound a commit. */
export interface DocLimits extends StateLimits {
  maxRequestBytes: number;
}

export interface DocPorts {
  state: State;
  limits: DocLimits;
  /** What the person may do to the page. */
  access: ViewerAccess;
  timers: Timers;
  /** An id that no block has. */
  ids: () => string;
  /** A number from 0 to 1, 1 excluded. */
  random: () => number;
  /** Plugins of the editor, such as its input rules. */
  plugins: readonly Plugin[];
}

/**
 * What just became of the person's work: `kept-yours` when someone else wrote or removed a block they had unsaved text
 * in, which the document keeps, and `removed-by-other` when someone else removed the block their cursor was in.
 */
export type DocNotice = "kept-yours" | "removed-by-other";

export interface DocStatus {
  /** Whether the Store has all of the document. */
  saved: boolean;
  /** Whether the document has all that the Store had at the last look. False until it is first read. */
  current: boolean;
  /** Whether nothing can be saved, or not any more: the person may not write, or the host took the view down. */
  readOnly: boolean;
  /** The ids of the blocks that the Store refuses as they are. They are unsaved, and so is every deletion until they are. */
  refused: readonly string[];
  /** Goes away by itself. */
  notice?: DocNotice;
}

export interface DocSession {
  /** The editor as it is now. Its history is its own: undo with `prosemirror-history`. */
  editor(): EditorState;
  /** Makes a person's edit. While the session is read-only, one that changes the document is dropped. */
  dispatch(transaction: Transaction): void;
  /** Calls `listen` now and whenever the editor or the status changes. */
  watch(listen: (editor: EditorState, status: DocStatus) => void): Cancel;
  /** Sends now what would be sent in a while. A commit under way is waited for, and what is unsaved then follows it. */
  flush(): void;
  /** Sends what is unsaved, unless a commit is under way, and stops. */
  close(): void;
}
