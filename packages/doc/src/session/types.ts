import type { State } from "@agentpages/client";
import type { Cancel, Timers, ViewerAccess } from "@agentpages/protocol";
import type * as Y from "yjs";

/** What a session works with: the state of the page, as a client has it. */
export interface DocPorts {
  state: State;
  /** What the person may do to the page. */
  access: ViewerAccess;
  timers: Timers;
}

/** How a document is. */
export interface DocStatus {
  /** Whether everything typed is saved. */
  saved: boolean;
  /** Whether what others write arrives, and no save goes without an answer. */
  current: boolean;
  /** Whether nothing typed is saved, or not any more: the person may not write, or the host took the view down. */
  readOnly: boolean;
  /** What the Store repaired of what the person saved, in words, for a while after it did. */
  notices: readonly string[];
}

/** The text of a page as a live Yjs document, which a person edits and which is kept equal to the Store's. */
export interface DocSession {
  /**
   * Calls `listen` now and on every change of the status or of the document. `body` is the text that holds the blocks,
   * and is null until the document was read. It is another one after a resync to a document that was deleted.
   */
  watch(listen: (body: Y.Text | null, status: DocStatus) => void): Cancel;
  /** Keeps what others write waiting until it is cancelled, while the person composes a character. */
  hold(): Cancel;
  /** Saves at once. */
  flush(): void;
  close(): void;
}
