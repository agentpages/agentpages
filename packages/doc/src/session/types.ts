import type { State } from "@agentpages/client";
import type { Cancel, Timers } from "@agentpages/protocol";
import type * as Y from "yjs";

/** What a session works with: the state of the page, as a client has it. */
export interface DocPorts {
  state: State;
  timers: Timers;
}

/** How a document is. */
export interface DocStatus {
  /** Whether everything typed is saved. */
  saved: boolean;
  /** Whether what others write arrives. */
  current: boolean;
  /** Whether nothing typed is saved any more. */
  readOnly: boolean;
}

/** The text of a page as a live Yjs document, which a person edits and which is kept equal to the Store's. */
export interface DocSession {
  /**
   * Calls `listen` now and on every change of the status or of the document. `body` holds the blocks, and is null until
   * the document was read. After a resync it is another one.
   */
  watch(listen: (body: Y.XmlFragment | null, status: DocStatus) => void): Cancel;
  /** Keeps what others write waiting until it is cancelled, while the person composes a character. */
  hold(): Cancel;
  /** Saves at once. */
  flush(): void;
  close(): void;
}
